import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  forecast,
  type ForecastItem,
  type GivenDose,
  type Schedule,
} from "@/lib/clinical/immunization";
import {
  loadSchedules,
  scheduleSchema,
  vaccineOptions,
} from "@/lib/clinical/immunization-data";

// SYNTHETIC TEST SCHEDULE — NOT FOR CLINICAL USE. The vaccines do not exist
// and every age and interval is invented so the arithmetic is easy to check.
const synthetic: Schedule = {
  id: "synthetic",
  version: "TEST",
  source: "SYNTHETIC TEST DATA — NOT FOR CLINICAL USE",
  overdueGraceDays: 14,
  vaccines: [
    {
      code: "TESTVAX-A",
      name: "Test vaccine A",
      doses: [
        {
          label: "Dose 1",
          minAgeDays: 40,
          recommendedAgeDays: 60,
          maxAgeDays: null,
          minIntervalFromPreviousDays: null,
        },
        {
          label: "Dose 2",
          minAgeDays: 70,
          recommendedAgeDays: 120,
          maxAgeDays: null,
          minIntervalFromPreviousDays: 28,
        },
        {
          label: "Dose 3",
          minAgeDays: 150,
          recommendedAgeDays: 180,
          maxAgeDays: 400,
          minIntervalFromPreviousDays: 56,
        },
      ],
    },
    {
      code: "TESTVAX-B",
      name: "Test vaccine B",
      doses: [
        {
          label: "Single dose",
          minAgeDays: 0,
          recommendedAgeDays: 0,
          maxAgeDays: 30,
          minIntervalFromPreviousDays: null,
        },
      ],
    },
  ],
};

const DOB = "2026-01-01";
/** The calendar date `n` days after the date of birth. */
const d = (n: number) =>
  new Date(Date.parse(`${DOB}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const dose = (
  id: string,
  code: string | null,
  day: number,
  verified = true,
): GivenDose => ({
  id,
  vaccineCode: code,
  givenOn: d(day),
  verified,
});
const run = (history: GivenDose[], today: number, schedules: Schedule[] = [synthetic]) =>
  forecast({ dob: DOB }, history, schedules, d(today));
const pick = (items: ForecastItem[], code: string, n: number) =>
  items.find((item) => item.vaccineCode === code && item.doseNumber === n);

describe("immunization forecaster (synthetic schedule)", () => {
  it("test helper counts calendar days correctly", () => {
    expect(d(0)).toBe("2026-01-01");
    expect(d(60)).toBe("2026-03-02");
    expect(d(120)).toBe("2026-05-01");
    expect(d(400)).toBe("2027-02-05");
  });

  it("with no history, forecasts every dose from the date of birth", () => {
    const result = run([], 10);
    expect(result.complete).toEqual([]);
    expect(pick(result.due, "TESTVAX-B", 1)).toMatchObject({ recommendedOn: d(0) });
    expect(pick(result.upcoming, "TESTVAX-A", 1)).toMatchObject({
      earliestOn: d(40),
      recommendedOn: d(60),
      status: "upcoming",
    });
    expect(pick(result.upcoming, "TESTVAX-A", 1)!.dependsOnEarlierDose).toBeUndefined();
    expect(pick(result.upcoming, "TESTVAX-A", 2)).toMatchObject({
      earliestOn: d(88),
      recommendedOn: d(120),
      dependsOnEarlierDose: true,
    });
    expect(pick(result.upcoming, "TESTVAX-A", 3)).toMatchObject({
      earliestOn: d(176),
      recommendedOn: d(180),
      dependsOnEarlierDose: true,
    });
    expect(result.reliesOnUnverified).toBe(false);
  });

  it("moves from upcoming to due to overdue around the recommended date", () => {
    expect(pick(run([], 59).upcoming, "TESTVAX-A", 1)).toBeDefined();
    expect(pick(run([], 60).due, "TESTVAX-A", 1)).toBeDefined();
    expect(pick(run([], 74).due, "TESTVAX-A", 1)).toBeDefined();
    expect(pick(run([], 75).overdue, "TESTVAX-A", 1)).toMatchObject({
      status: "overdue",
    });
  });

  it("only the next dose of a series can be due or overdue", () => {
    const result = run([], 300);
    expect(result.overdue.map((item) => item.doseNumber)).toEqual([1]);
    expect(pick(result.upcoming, "TESTVAX-A", 2)).toMatchObject({
      earliestOn: d(328),
      recommendedOn: d(328),
      dependsOnEarlierDose: true,
    });
    expect(pick(result.upcoming, "TESTVAX-A", 3)).toMatchObject({
      recommendedOn: d(384),
    });
  });

  it("counts doses given on time and forecasts the next from the real date", () => {
    const result = run([dose("a1", "TESTVAX-A", 60)], 100);
    expect(pick(result.complete, "TESTVAX-A", 1)).toMatchObject({
      givenDoseId: "a1",
      givenOn: d(60),
      doseLabel: "Dose 1",
    });
    const next = pick(result.upcoming, "TESTVAX-A", 2)!;
    expect(next).toMatchObject({ earliestOn: d(88), recommendedOn: d(120) });
    expect(next.dependsOnEarlierDose).toBeUndefined();
    expect(pick(result.upcoming, "TESTVAX-A", 3)).toMatchObject({
      earliestOn: d(176),
      recommendedOn: d(180),
    });
  });

  it("completes a whole series", () => {
    const result = run(
      [
        dose("a1", "TESTVAX-A", 60),
        dose("a2", "TESTVAX-A", 120),
        dose("a3", "TESTVAX-A", 180),
      ],
      200,
    );
    expect(
      result.complete.filter((item) => item.vaccineCode === "TESTVAX-A"),
    ).toHaveLength(3);
    expect([...result.due, ...result.overdue, ...result.upcoming]).toEqual([]);
    expect(result.invalid).toEqual([]);
  });

  it("catch-up: a late dose pushes later doses by the minimum interval", () => {
    const result = run([dose("a1", "TESTVAX-A", 200)], 205);
    expect(pick(result.upcoming, "TESTVAX-A", 2)).toMatchObject({
      earliestOn: d(228),
      recommendedOn: d(228),
    });
    expect(pick(result.upcoming, "TESTVAX-A", 3)).toMatchObject({
      earliestOn: d(284),
      recommendedOn: d(284),
      dependsOnEarlierDose: true,
    });
  });

  it("catch-up dose is due once its minimum interval has passed", () => {
    const result = run([dose("a1", "TESTVAX-A", 200)], 230);
    expect(pick(result.due, "TESTVAX-A", 2)).toMatchObject({ recommendedOn: d(228) });
  });

  it("lists a dose as past its maximum age instead of due", () => {
    expect(pick(run([], 31).pastMaxAge, "TESTVAX-B", 1)).toMatchObject({
      status: "past_max_age",
    });
    expect(pick(run([], 30).overdue, "TESTVAX-B", 1)).toBeDefined();
    // Dose 3 cannot fit before its maximum age when the series starts very late.
    const late = run([dose("a1", "TESTVAX-A", 330)], 331);
    expect(pick(late.upcoming, "TESTVAX-A", 2)).toMatchObject({ recommendedOn: d(358) });
    expect(pick(late.pastMaxAge, "TESTVAX-A", 3)).toBeDefined();
  });

  it("does not count a dose given before the minimum age", () => {
    const result = run([dose("early", "TESTVAX-A", 30), dose("ok", "TESTVAX-A", 60)], 61);
    expect(result.invalid).toEqual([
      {
        scheduleId: "synthetic",
        vaccineCode: "TESTVAX-A",
        givenDoseId: "early",
        givenOn: d(30),
        reason: "before_min_age",
      },
    ]);
    expect(pick(result.complete, "TESTVAX-A", 1)).toMatchObject({ givenDoseId: "ok" });
  });

  it("does not count a dose given too soon after the previous one", () => {
    const result = run([dose("a1", "TESTVAX-A", 60), dose("soon", "TESTVAX-A", 80)], 81);
    expect(result.invalid.map((item) => item.reason)).toEqual([
      "too_soon_after_previous",
    ]);
    expect(pick(result.upcoming, "TESTVAX-A", 2)).toMatchObject({ earliestOn: d(88) });
  });

  it("flags extra doses and doses dated before birth", () => {
    const result = run(
      [
        dose("b1", "TESTVAX-B", 0),
        dose("b2", "TESTVAX-B", 5),
        dose("x", "TESTVAX-A", -3),
      ],
      10,
    );
    expect(result.invalid.map((item) => [item.givenDoseId, item.reason])).toEqual([
      ["x", "before_birth"],
      ["b2", "extra_dose"],
    ]);
    expect(pick(result.complete, "TESTVAX-B", 1)).toMatchObject({ givenDoseId: "b1" });
  });

  it("ignores records without a code or with a code the schedule does not have", () => {
    const result = run([dose("n", null, 60), dose("o", "SOMETHING-ELSE", 60)], 61);
    expect(result.complete).toEqual([]);
    expect(result.invalid).toEqual([]);
  });

  it("says when it relies on unverified history", () => {
    expect(run([dose("a1", "TESTVAX-A", 60, false)], 61).reliesOnUnverified).toBe(true);
    expect(run([dose("a1", "TESTVAX-A", 60, true)], 61).reliesOnUnverified).toBe(false);
    // An unverified dose that does not count is not relied on.
    expect(run([dose("early", "TESTVAX-A", 10, false)], 61).reliesOnUnverified).toBe(
      false,
    );
  });

  it("is not affected by the order of the history", () => {
    const a = run([dose("a2", "TESTVAX-A", 120), dose("a1", "TESTVAX-A", 60)], 130);
    const b = run([dose("a1", "TESTVAX-A", 60), dose("a2", "TESTVAX-A", 120)], 130);
    expect(a).toEqual(b);
    expect(pick(a.complete, "TESTVAX-A", 2)).toMatchObject({ givenDoseId: "a2" });
  });

  it("forecasts each schedule separately from the same history", () => {
    const other: Schedule = {
      ...synthetic,
      id: "synthetic-two",
      vaccines: [
        {
          code: "TESTVAX-A",
          name: "Test vaccine A",
          doses: [{ ...synthetic.vaccines[0]!.doses[0]!, recommendedAgeDays: 45 }],
        },
      ],
    };
    const result = run([dose("a1", "TESTVAX-A", 60)], 61, [synthetic, other]);
    expect(
      result.complete
        .filter((item) => item.givenDoseId === "a1")
        .map((i) => i.scheduleId),
    ).toEqual(["synthetic", "synthetic-two"]);
    const none = run([], 50, [synthetic, other]);
    expect(none.due.map((item) => item.scheduleId)).toContain("synthetic-two");
    expect(pick(none.upcoming, "TESTVAX-A", 1)!.scheduleId).toBe("synthetic");
  });

  it("sorts what is due and overdue by date", () => {
    const result = run([], 400, [synthetic]);
    const dates = result.overdue.map((item) => item.recommendedOn);
    expect(dates).toEqual([...dates].sort());
  });

  it("returns nothing when there are no schedules", () => {
    expect(run([dose("a1", "TESTVAX-A", 60)], 61, [])).toEqual({
      complete: [],
      overdue: [],
      due: [],
      upcoming: [],
      pastMaxAge: [],
      invalid: [],
      reliesOnUnverified: false,
    });
  });
});

describe("schedule loader", () => {
  async function fixture(signed: boolean, schedule: unknown) {
    const root = await mkdtemp(path.join(tmpdir(), "schedules-"));
    await writeFile(
      path.join(root, "SIGNOFF.json"),
      JSON.stringify(
        signed
          ? [
              {
                dataset: "immunization/pps-pidsp",
                version: "TEST",
                reviewedBy: "Synthetic Fixture",
                reviewedOn: "2026-01-01",
              },
            ]
          : [],
      ),
    );
    const folder = path.join(root, "immunization", "pps-pidsp");
    await mkdir(folder, { recursive: true });
    await writeFile(path.join(folder, "schedule-TEST.json"), JSON.stringify(schedule));
    return root;
  }
  const file = { ...synthetic, id: "pps-pidsp" };

  it("the repository has no signed-off schedule yet", async () => {
    const data = await loadSchedules();
    expect(data.schedules).toEqual([]);
    expect(data.missing.map((item) => item.reason)).toEqual([
      "not_signed_off",
      "not_signed_off",
    ]);
  });

  it("refuses a schedule without a sign-off entry, even when the file exists", async () => {
    const data = await loadSchedules(await fixture(false, file));
    expect(data.schedules).toEqual([]);
  });

  it("loads a signed-off schedule and lists its vaccines", async () => {
    const data = await loadSchedules(await fixture(true, file));
    expect(data.schedules).toHaveLength(1);
    expect(data.schedules[0]!.reviewedBy).toBe("Synthetic Fixture");
    expect(vaccineOptions(data)).toEqual([
      { code: "TESTVAX-A", name: "Test vaccine A" },
      { code: "TESTVAX-B", name: "Test vaccine B" },
    ]);
  });

  it("rejects a file whose id or version does not match", async () => {
    for (const bad of [
      { ...file, id: "doh-epi" },
      { ...file, version: "OTHER" },
      { ...file, overdueGraceDays: undefined },
    ]) {
      const data = await loadSchedules(await fixture(true, bad));
      expect(data.schedules).toEqual([]);
      expect(data.missing).toContainEqual({
        dataset: "immunization/pps-pidsp",
        reason: "file_invalid",
      });
    }
  });

  it("validates dose ages and duplicate codes", () => {
    const first = file.vaccines[0]!;
    expect(scheduleSchema.safeParse(file).success).toBe(true);
    expect(scheduleSchema.safeParse({ ...file, vaccines: [first, first] }).success).toBe(
      false,
    );
    expect(
      scheduleSchema.safeParse({
        ...file,
        vaccines: [{ ...first, doses: [{ ...first.doses[0]!, recommendedAgeDays: 1 }] }],
      }).success,
    ).toBe(false);
    expect(
      scheduleSchema.safeParse({
        ...file,
        vaccines: [{ ...first, doses: [{ ...first.doses[0]!, maxAgeDays: 50 }] }],
      }).success,
    ).toBe(false);
  });
});
