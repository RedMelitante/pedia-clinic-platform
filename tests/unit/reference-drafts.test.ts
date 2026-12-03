import { readFileSync } from "node:fs";
import { cp, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { loadDosingRules } from "@/lib/clinical/dosing-data";
import { score } from "@/lib/clinical/growth";
import { loadGrowthData, tablesFor } from "@/lib/clinical/growth-data";
import { loadSchedules } from "@/lib/clinical/immunization-data";
import { readSignOffs, REFERENCE_ROOT } from "@/lib/clinical/reference";

/**
 * The draft files in `reference-data/` wait for the pediatrician. These tests
 * prove two things without writing any clinical value here: the app ignores
 * the drafts as they stand, and the drafts are well-formed, so adding the
 * sign-off entries is the only step left to switch them on.
 */
const DRAFTS = [
  { dataset: "growth/who-0-5", version: "2006.1" },
  { dataset: "growth/who-5-19", version: "2007.1" },
  { dataset: "immunization/doh-epi", version: "2026-draft1" },
  { dataset: "immunization/pps-pidsp", version: "2026-draft1" },
  { dataset: "dosing", version: "2026-draft1" },
];

async function signedCopy(): Promise<string> {
  const root = await mkdtemp(path.join(tmpdir(), "reference-drafts-"));
  await cp(REFERENCE_ROOT, root, { recursive: true });
  await writeFile(
    path.join(root, "SIGNOFF.json"),
    JSON.stringify(
      DRAFTS.map((draft) => ({
        ...draft,
        reviewedBy: "Test Only, not a real reviewer",
        reviewedOn: "2000-01-01",
      })),
    ),
  );
  return root;
}

describe("draft reference data", () => {
  it("is not used by the app until a real sign-off entry exists", async () => {
    const signed = (await readSignOffs()).map((entry) => entry.dataset);
    const growth = await loadGrowthData();
    const schedules = await loadSchedules();
    const dosing = await loadDosingRules();
    for (const { dataset } of DRAFTS) {
      if (signed.includes(dataset)) continue;
      if (dataset.startsWith("growth/"))
        expect(growth.missing).toContainEqual({ dataset, reason: "not_signed_off" });
      else if (dataset.startsWith("immunization/"))
        expect(schedules.missing).toContainEqual({ dataset, reason: "not_signed_off" });
      else expect(dosing).toEqual({ available: false, reason: "not_signed_off" });
    }
  });

  it("says DRAFT in every unsigned schedule and dosing file", async () => {
    const signed = (await readSignOffs()).map((entry) => entry.dataset);
    const files: [string, string][] = [
      ["immunization/doh-epi", "immunization/doh-epi/schedule-2026-draft1.json"],
      ["immunization/pps-pidsp", "immunization/pps-pidsp/schedule-2026-draft1.json"],
      ["dosing", "dosing/rules-2026-draft1.json"],
    ];
    for (const [dataset, file] of files) {
      if (signed.includes(dataset)) continue;
      const parsed = JSON.parse(
        readFileSync(path.join(REFERENCE_ROOT, ...file.split("/")), "utf8"),
      ) as { source: string };
      expect(parsed.source).toMatch(/^DRAFT FOR PEDIATRICIAN REVIEW, NOT SIGNED OFF/);
    }
  });

  it("loads cleanly once signed off (checked in a temporary copy)", async () => {
    const root = await signedCopy();

    const growth = await loadGrowthData(root);
    expect(growth.missing).toEqual([]);
    expect(growth.tables).toHaveLength(18);
    // The median of any row scores z = 0, and the two datasets meet without
    // a gap at 5 years, for every indicator that continues past 5.
    for (const sex of ["male", "female"] as const) {
      for (const indicator of [
        "weight_for_age",
        "length_height_for_age",
        "bmi_for_age",
      ] as const) {
        const tables = tablesFor(growth, indicator, sex);
        expect(tables).toHaveLength(2);
        for (const table of tables) {
          const row = table.rows[Math.floor(table.rows.length / 2)]!;
          const scored = score([table], () => row.x, row.M);
          expect(scored?.z).toBeCloseTo(0, 10);
        }
        for (const days of [1826, 1827, 1840, 1857]) {
          const scored = score(
            tables,
            (unit) => (unit === "month" ? days / 30.4375 : days),
            tables[0]!.rows.at(-1)!.M,
          );
          expect(scored, `${indicator} ${sex} day ${days}`).toBeDefined();
        }
      }
    }

    const schedules = await loadSchedules(root);
    expect(schedules.missing).toEqual([]);
    expect(schedules.schedules.map((schedule) => schedule.id).sort()).toEqual([
      "doh-epi",
      "pps-pidsp",
    ]);

    const dosing = await loadDosingRules(root);
    expect(dosing.available).toBe(true);
  });
});
