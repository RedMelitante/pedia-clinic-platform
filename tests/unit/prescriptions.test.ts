import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { DEFAULT_CERTIFICATES, fillTemplate, PLACEHOLDERS } from "@/lib/certificates";
import { calculateDose, searchRules, type DosingRule } from "@/lib/clinical/dosing";
import { loadDosingRules } from "@/lib/clinical/dosing-data";
import { REFERENCE_ROOT } from "@/lib/clinical/reference";
import {
  ATTACHMENT_MAX_BYTES,
  issueCertificateSchema,
  safeFileName,
} from "@/lib/validation/document";
import { addItemSchema, finalizeSchema } from "@/lib/validation/prescription";

// Every drug name and number below is SYNTHETIC TEST DATA with round values
// chosen so the arithmetic can be checked by hand. None of it is a real
// dosing rule and none of it may be used for patients.
const perDose: DosingRule = {
  id: "test-per-dose",
  genericName: "Testdrug Alpha",
  basis: "per_dose",
  mgPerKgMin: 10,
  mgPerKgMax: 20,
  dosesPerDay: [2, 4],
  maxMgPerDose: 300,
  maxMgPerDay: 1000,
  minAgeDays: 30,
};
const perDay: DosingRule = {
  id: "test-per-day",
  genericName: "Testdrug Beta",
  basis: "per_day",
  mgPerKgMin: 40,
  mgPerKgMax: 80,
  dosesPerDay: [2, 3],
  maxMgPerDose: null,
  maxMgPerDay: null,
  minAgeDays: null,
};

describe("dose arithmetic (synthetic rules)", () => {
  it("multiplies a per-dose rule by weight", () => {
    const result = calculateDose(perDose, { weightKg: 10, dosesPerDay: 2, ageDays: 400 });
    expect(result).toMatchObject({
      perDose: { min: 100, max: 200 },
      perDay: { min: 200, max: 400 },
      cappedBy: [],
    });
  });

  it("divides a per-day rule across the doses", () => {
    const result = calculateDose(perDay, { weightKg: 12, dosesPerDay: 3, ageDays: 400 });
    expect(result).toMatchObject({
      perDose: { min: 160, max: 320 },
      perDay: { min: 480, max: 960 },
      cappedBy: [],
    });
  });

  it("applies the maximum per dose and keeps the uncapped working", () => {
    const result = calculateDose(perDose, { weightKg: 20, dosesPerDay: 2, ageDays: 400 });
    expect(result).toMatchObject({
      uncapped: { perDose: { min: 200, max: 400 }, perDay: { min: 400, max: 800 } },
      perDose: { min: 200, max: 300 },
      perDay: { min: 400, max: 600 },
      cappedBy: ["maxMgPerDose"],
    });
  });

  it("applies the maximum per day", () => {
    const result = calculateDose(perDose, { weightKg: 14, dosesPerDay: 4, ageDays: 400 });
    // 14 kg × 20 mg/kg × 4 = 1120 mg/day, above the 1000 mg/day maximum.
    expect(result).toMatchObject({
      perDose: { min: 140, max: 250 },
      perDay: { min: 560, max: 1000 },
      cappedBy: ["maxMgPerDay"],
    });
  });

  it("rounds to two decimals", () => {
    const result = calculateDose(perDay, { weightKg: 3.33, dosesPerDay: 3, ageDays: 5 });
    expect(result).toMatchObject({ perDose: { min: 44.4, max: 88.8 } });
  });

  it("refuses instead of guessing", () => {
    const base = { weightKg: 10, dosesPerDay: 2, ageDays: 400 };
    expect(calculateDose(perDose, { ...base, weightKg: 0 })).toEqual({
      refused: "bad_weight",
    });
    expect(calculateDose(perDose, { ...base, weightKg: Number.NaN })).toEqual({
      refused: "bad_weight",
    });
    expect(calculateDose(perDose, { ...base, dosesPerDay: 3 })).toEqual({
      refused: "doses_per_day_not_allowed",
    });
    expect(calculateDose(perDose, { ...base, ageDays: 29 })).toEqual({
      refused: "below_min_age",
    });
  });

  it("finds rules by every word of the query", () => {
    expect(searchRules([perDose, perDay], "testdrug")).toHaveLength(2);
    expect(searchRules([perDose, perDay], "beta test")).toEqual([perDay]);
    expect(searchRules([perDose, perDay], "  ")).toEqual([]);
  });
});

describe("dosing rules loader", () => {
  const goodFile = { version: "TEST", source: "Synthetic fixture", rules: [perDose] };

  async function fixture(signed: boolean, file: unknown, version = "TEST") {
    const root = await mkdtemp(path.join(tmpdir(), "dosing-"));
    await writeFile(
      path.join(root, "SIGNOFF.json"),
      JSON.stringify(
        signed
          ? [
              {
                dataset: "dosing",
                version,
                reviewedBy: "Synthetic Fixture",
                reviewedOn: "2026-01-01",
              },
            ]
          : [],
      ),
    );
    await mkdir(path.join(root, "dosing"));
    if (file !== undefined)
      await writeFile(
        path.join(root, "dosing", "rules-TEST.json"),
        typeof file === "string" ? file : JSON.stringify(file),
      );
    return root;
  }

  it("has no rules in the repository until a pediatrician signs them off", async () => {
    expect(await loadDosingRules(REFERENCE_ROOT)).toEqual({
      available: false,
      reason: "not_signed_off",
    });
  });

  it("refuses a file that is not signed off", async () => {
    expect(await loadDosingRules(await fixture(false, goodFile))).toEqual({
      available: false,
      reason: "not_signed_off",
    });
  });

  it("loads a signed-off file", async () => {
    const data = await loadDosingRules(await fixture(true, goodFile));
    expect(data).toMatchObject({
      available: true,
      version: "TEST",
      reviewedBy: "Synthetic Fixture",
    });
    expect(data.available && data.rules[0]!.id).toBe("test-per-dose");
  });

  it("reports a missing or malformed file", async () => {
    expect(await loadDosingRules(await fixture(true, undefined))).toEqual({
      available: false,
      reason: "file_missing",
    });
    for (const bad of [
      "not json",
      { ...goodFile, version: "OTHER" },
      { ...goodFile, rules: [] },
      { ...goodFile, rules: [perDose, perDose] },
      { ...goodFile, rules: [{ ...perDose, mgPerKgMax: 5 }] },
      { ...goodFile, rules: [{ ...perDose, mgPerKgMin: -1 }] },
      { ...goodFile, rules: [{ ...perDose, dosesPerDay: [] }] },
    ]) {
      expect(await loadDosingRules(await fixture(true, bad))).toEqual({
        available: false,
        reason: "file_invalid",
      });
    }
  });
});

describe("certificates", () => {
  it("fills known placeholders and blanks missing ones", () => {
    expect(
      fillTemplate("{patient_name}, {age}. Seen {date}. {diagnosis}", {
        patient_name: "Alpha Testchild",
        age: "2 y 4 mo",
        date: "Dec 3, 2026",
      }),
    ).toBe("Alpha Testchild, 2 y 4 mo. Seen Dec 3, 2026. ");
  });

  it("leaves unknown braces alone", () => {
    expect(fillTemplate("{not_a_field} {date}", { date: "today" })).toBe(
      "{not_a_field} today",
    );
  });

  it("uses only known placeholders in the built-in wording", () => {
    for (const body of Object.values(DEFAULT_CERTIFICATES)) {
      for (const [, name] of body.matchAll(/\{([a-z_]+)\}/g)) {
        expect(PLACEHOLDERS as readonly string[]).toContain(name);
      }
    }
  });

  it("requires wording to issue", () => {
    const base = {
      clinicId: "11111111-1111-4111-8111-111111111111",
      patientId: "22222222-2222-4222-8222-222222222222",
      type: "med_cert",
    };
    expect(issueCertificateSchema.safeParse({ ...base, body: " " }).success).toBe(false);
    expect(issueCertificateSchema.safeParse({ ...base, body: "Text" }).success).toBe(
      true,
    );
    expect(
      issueCertificateSchema.safeParse({ ...base, type: "attachment", body: "Text" })
        .success,
    ).toBe(false);
  });
});

describe("attachments", () => {
  it("makes file names safe for storage", () => {
    expect(safeFileName("CBC result (Dec 3).pdf")).toBe("CBC-result-Dec-3-.pdf");
    expect(safeFileName("../../etc/passwd")).toBe("file..-..-etc-passwd");
    expect(safeFileName("résumé.png")).toMatch(/^[A-Za-z0-9._-]+\.png$/);
    expect(safeFileName("???")).toBe("file");
    expect(safeFileName(".env")).toBe("file.env");
    expect(safeFileName(`${"a".repeat(200)}.pdf`)).toHaveLength(80);
    expect(safeFileName("a/b\\c.pdf")).not.toMatch(/[\\/]/);
  });

  it("allows up to 10 MB", () => {
    expect(ATTACHMENT_MAX_BYTES).toBe(10 * 1024 * 1024);
  });
});

describe("prescription validation", () => {
  const ref = {
    clinicId: "11111111-1111-4111-8111-111111111111",
    patientId: "22222222-2222-4222-8222-222222222222",
    prescriptionId: "33333333-3333-4333-8333-333333333333",
  };
  const item = {
    ...ref,
    genericName: "Testdrug Alpha",
    brandName: "",
    strength: "",
    form: "",
    dose: "",
    frequency: "",
    duration: "",
    quantity: "",
    instructions: "",
    isDangerousDrug: false,
    saveFavourite: false,
    doseRuleId: "",
    dosesPerDay: "",
  };

  it("needs a generic name", () => {
    expect(addItemSchema.safeParse(item).success).toBe(true);
    expect(addItemSchema.safeParse({ ...item, genericName: "  " }).success).toBe(false);
  });

  it("accepts only whole positive doses per day", () => {
    expect(addItemSchema.safeParse({ ...item, dosesPerDay: "3" }).success).toBe(true);
    expect(addItemSchema.safeParse({ ...item, dosesPerDay: "0" }).success).toBe(false);
    expect(addItemSchema.safeParse({ ...item, dosesPerDay: "1.5" }).success).toBe(false);
    expect(addItemSchema.safeParse({ ...item, dosesPerDay: "x" }).success).toBe(false);
  });

  it("needs the confirmation tick to finalise", () => {
    expect(finalizeSchema.safeParse({ ...ref, confirm: true }).success).toBe(true);
    expect(finalizeSchema.safeParse({ ...ref, confirm: false }).success).toBe(false);
  });
});
