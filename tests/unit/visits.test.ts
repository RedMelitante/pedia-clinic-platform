import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  loadIcd10,
  parseCsvLine,
  readSignOffs,
  searchIcd10,
} from "@/lib/clinical/reference";
import { VISIT_TYPES } from "@/lib/validation/appointment";
import { diagnosisSchema, kgToGrams, vitalsSchema } from "@/lib/validation/visit";
import {
  blankNote,
  DEFAULT_TEMPLATES,
  parseNote,
  resolveTemplate,
  sectionsFromLines,
} from "@/lib/visit-templates";
import { gramsToKgText, vitalsParts } from "@/lib/vitals";

const ID = "7d5f6a52-5a0e-4c0e-9d3c-0d8f5b3c2a11";
const blankVitals = {
  clinicId: ID,
  patientId: ID,
  weightKg: "",
  lengthCm: "",
  heightCm: "",
  headCircCm: "",
  tempC: "",
  heartRate: "",
  respRate: "",
  o2Sat: "",
};

describe("vitals validation", () => {
  it("needs at least one measurement", () => {
    const result = vitalsSchema.safeParse(blankVitals);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe("errors.vitalsEmpty");
  });

  it("accepts a partial set and converts weight to grams exactly", () => {
    const parsed = vitalsSchema.parse({ ...blankVitals, weightKg: "9.8", tempC: "36.8" });
    expect(parsed.weightKg).toBe(9.8);
    expect(parsed.heartRate).toBeUndefined();
    expect(kgToGrams(9.8)).toBe(9800);
    expect(kgToGrams(3.335)).toBe(3335);
    expect(gramsToKgText(9800)).toBe("9.8");
  });

  it("rejects typing mistakes and non-numbers", () => {
    expect(vitalsSchema.safeParse({ ...blankVitals, weightKg: "9800" }).success).toBe(
      false,
    );
    expect(vitalsSchema.safeParse({ ...blankVitals, tempC: "368" }).success).toBe(false);
    expect(vitalsSchema.safeParse({ ...blankVitals, heartRate: "12.5" }).success).toBe(
      false,
    );
    expect(vitalsSchema.safeParse({ ...blankVitals, o2Sat: "abc" }).success).toBe(false);
  });

  it("lists only what was measured", () => {
    expect(
      vitalsParts({
        id: ID,
        measured_at: "2026-12-03T01:00:00Z",
        weight_g: 9800,
        length_cm: null,
        height_cm: null,
        head_circ_cm: null,
        temp_c: 36.8,
        heart_rate: null,
        resp_rate: null,
        o2_sat: null,
      }),
    ).toEqual(["Weight 9.8 kg", "Temp 36.8 °C"]);
  });
});

describe("visit note templates", () => {
  it("has built-in headings for every visit type", () => {
    for (const type of VISIT_TYPES) {
      const keys = DEFAULT_TEMPLATES[type].map((section) => section.key);
      expect(keys.length).toBeGreaterThan(0);
      expect(new Set(keys).size).toBe(keys.length);
    }
  });

  it("prefers the clinic's own headings and ignores broken data", () => {
    expect(resolveTemplate("sick", [{ key: "s1", label: "Own heading" }])).toEqual([
      { key: "s1", label: "Own heading" },
    ]);
    expect(resolveTemplate("sick", [{ nope: true }])).toBe(DEFAULT_TEMPLATES.sick);
    expect(resolveTemplate("sick", undefined)).toBe(DEFAULT_TEMPLATES.sick);
  });

  it("copies headings into a blank note and reads it back", () => {
    const note = blankNote(sectionsFromLines(" First \n\nSecond\n"));
    expect(note.sections).toEqual([
      { key: "s1", label: "First", text: "" },
      { key: "s2", label: "Second", text: "" },
    ]);
    expect(parseNote(note)).toEqual(note.sections);
    expect(parseNote(null)).toEqual([]);
    expect(parseNote({ sections: "x" })).toEqual([]);
  });
});

describe("diagnosis validation", () => {
  it("needs text and treats a blank code as none", () => {
    const base = { clinicId: ID, visitId: ID, icd10Code: "", isPrimary: false };
    expect(diagnosisSchema.safeParse({ ...base, description: " " }).success).toBe(false);
    expect(
      diagnosisSchema.parse({ ...base, description: "Sample text" }).icd10Code,
    ).toBeUndefined();
  });
});

// Fixture rows are made-up strings, not real ICD-10 content.
describe("ICD-10 reference loader", () => {
  async function fixture(signOff: unknown, csv?: string) {
    const root = await mkdtemp(path.join(tmpdir(), "refdata-"));
    await writeFile(path.join(root, "SIGNOFF.json"), JSON.stringify(signOff));
    if (csv !== undefined) {
      await mkdir(path.join(root, "icd10"));
      await writeFile(path.join(root, "icd10", "icd10-TEST.csv"), csv);
    }
    return root;
  }
  const signed = [
    {
      dataset: "icd10",
      version: "TEST",
      reviewedBy: "Test Reviewer",
      reviewedOn: "2026-01-01",
    },
  ];

  it("refuses a list that has no sign-off entry", async () => {
    const root = await fixture([], 'code,description\nZZ1,"Fixture one"\n');
    expect(await loadIcd10(root)).toEqual({ available: false, reason: "not_signed_off" });
  });

  it("the repository's own list is not signed off yet", async () => {
    expect((await loadIcd10()).available).toBe(false);
    expect(await readSignOffs()).toEqual([]);
  });

  it("reports a missing or malformed file", async () => {
    expect(await loadIcd10(await fixture(signed))).toEqual({
      available: false,
      reason: "file_missing",
    });
    expect(await loadIcd10(await fixture(signed, "wrong,header\nZZ1,x\n"))).toEqual({
      available: false,
      reason: "file_invalid",
    });
  });

  it("loads and searches a signed-off list", async () => {
    const root = await fixture(
      signed,
      'code,description\nZZ1,"Fixture one, with comma"\nZZ2,Fixture two\nYY9,Other row\n',
    );
    const list = await loadIcd10(root);
    expect(list.available).toBe(true);
    if (!list.available) return;
    expect(list.entries).toHaveLength(3);
    expect(list.entries[0]).toEqual({
      code: "ZZ1",
      description: "Fixture one, with comma",
    });
    expect(searchIcd10(list.entries, "zz").map((entry) => entry.code)).toEqual([
      "ZZ1",
      "ZZ2",
    ]);
    expect(searchIcd10(list.entries, "fixture two")).toHaveLength(1);
    expect(searchIcd10(list.entries, "  ")).toEqual([]);
  });

  it("parses quoted CSV fields", () => {
    expect(parseCsvLine('A1,"He said ""hi"", twice"')).toEqual([
      "A1",
      'He said "hi", twice',
    ]);
  });
});
