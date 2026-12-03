import { existsSync, readFileSync } from "node:fs";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { GrowthChart } from "@/components/growth-chart";
import {
  ageInDays,
  bmi,
  curve,
  INDICATORS,
  lmsAt,
  normalCdf,
  percentileFromZ,
  score,
  valueFromZ,
  zScoreFromLms,
  type GrowthTable,
  type Indicator,
  type Sex,
} from "@/lib/clinical/growth";
import { GROWTH_DATASETS, loadGrowthData, tablesFor } from "@/lib/clinical/growth-data";
import { parseCsvLine, REFERENCE_ROOT } from "@/lib/clinical/reference";
import { buildSeries } from "@/lib/growth-series";

// Every L, M, S value in this file is SYNTHETIC TEST DATA chosen so the
// arithmetic can be checked by hand. None of it is a WHO value.
describe("LMS arithmetic (synthetic values)", () => {
  it("is a plain standard score when L = 1", () => {
    const lms = { L: 1, M: 10, S: 0.1 };
    expect(zScoreFromLms(10, lms)).toBeCloseTo(0, 10);
    expect(zScoreFromLms(11, lms)).toBeCloseTo(1, 10);
    expect(zScoreFromLms(8, lms)).toBeCloseTo(-2, 10);
    // Beyond ±3 the adjusted score equals the plain one for symmetric tables.
    expect(zScoreFromLms(14, lms)).toBeCloseTo(4, 10);
    expect(zScoreFromLms(6, lms)).toBeCloseTo(-4, 10);
  });

  it("uses the logarithm when L = 0", () => {
    const lms = { L: 0, M: 10, S: 0.1 };
    expect(zScoreFromLms(10 * Math.exp(0.2), lms)).toBeCloseTo(2, 10);
    expect(zScoreFromLms(10 * Math.exp(-0.15), lms)).toBeCloseTo(-1.5, 10);
  });

  it("uses the power formula for other L", () => {
    expect(zScoreFromLms(19.36, { L: 0.5, M: 16, S: 0.1 })).toBeCloseTo(2, 10);
  });

  it("steps by the ±2 to ±3 distance beyond ±3 in skewed tables", () => {
    const lms = { L: 0, M: 10, S: 0.1 };
    // Hand calculation: SD2 = 12.2140, SD3 = 13.4986, value = 14.9182.
    expect(zScoreFromLms(14.9182, lms)).toBeCloseTo(4.105, 2);
    // Hand calculation: SD-2 = 8.1873, SD-3 = 7.4082, value = 6.7032.
    expect(zScoreFromLms(6.7032, lms)).toBeCloseTo(-3.905, 2);
  });

  it("round-trips between value and z-score", () => {
    for (const lms of [
      { L: 1, M: 50, S: 0.04 },
      { L: -0.3, M: 9, S: 0.11 },
      { L: 0, M: 16, S: 0.08 },
    ]) {
      for (const z of [-3, -1.2, 0, 0.7, 2.9]) {
        expect(zScoreFromLms(valueFromZ(z, lms), lms)).toBeCloseTo(z, 8);
      }
    }
  });

  it("rejects impossible input", () => {
    expect(zScoreFromLms(0, { L: 1, M: 10, S: 0.1 })).toBeNaN();
    expect(zScoreFromLms(5, { L: 1, M: 0, S: 0.1 })).toBeNaN();
  });

  it("turns z-scores into percentiles", () => {
    expect(normalCdf(0)).toBeCloseTo(0.5, 6);
    expect(normalCdf(1.96)).toBeCloseTo(0.975, 4);
    expect(normalCdf(-1.96)).toBeCloseTo(0.025, 4);
    expect(percentileFromZ(1) + percentileFromZ(-1)).toBeCloseTo(100, 6);
    expect(percentileFromZ(-2)).toBeCloseTo(2.275, 2);
  });

  it("interpolates between rows and never extrapolates", () => {
    const rows = [
      { x: 0, L: 1, M: 10, S: 0.1 },
      { x: 10, L: 1, M: 20, S: 0.2 },
      { x: 20, L: 0, M: 40, S: 0.2 },
    ];
    expect(lmsAt(rows, 0)).toEqual({ L: 1, M: 10, S: 0.1 });
    expect(lmsAt(rows, 20)).toEqual({ L: 0, M: 40, S: 0.2 });
    const middle = lmsAt(rows, 5)!;
    expect(middle.M).toBeCloseTo(15, 10);
    expect(middle.S).toBeCloseTo(0.15, 10);
    expect(lmsAt(rows, 15)!.L).toBeCloseTo(0.5, 10);
    expect(lmsAt(rows, -1)).toBeUndefined();
    expect(lmsAt(rows, 20.5)).toBeUndefined();
    expect(lmsAt([], 1)).toBeUndefined();
  });

  it("computes BMI and age in days", () => {
    expect(bmi(16_000, 100)).toBeCloseTo(16, 10);
    expect(bmi(10_000, 80)).toBeCloseTo(15.625, 10);
    expect(ageInDays("2024-02-28", "2024-03-01")).toBe(2);
    expect(ageInDays("2026-12-03", "2026-12-03")).toBe(0);
  });
});

const syntheticTable = (indicator: Indicator, sex: Sex, xUnit: "day" | "month" | "cm") =>
  ({
    dataset: "growth/synthetic",
    version: "TEST",
    indicator,
    sex,
    xUnit,
    // M grows by 1 per 100 x; not a real growth pattern.
    rows: [0, 100, 200, 300, 400].map((x) => ({ x, L: 1, M: 10 + x / 100, S: 0.1 })),
  }) satisfies GrowthTable;

describe("scoring and series (synthetic tables)", () => {
  const tables = [syntheticTable("weight_for_age", "female", "day")];

  it("scores against the first table that covers the point", () => {
    const result = score(tables, () => 100, 12.1)!;
    expect(result.z).toBeCloseTo(1, 10);
    expect(result.percentile).toBeCloseTo(84.13, 1);
    expect(result.dataset).toBe("growth/synthetic");
    expect(score(tables, () => 500, 12)).toBeUndefined();
    expect(score([], () => 100, 12)).toBeUndefined();
  });

  it("builds curves from a table", () => {
    const zero = curve(tables[0]!, 0);
    expect(zero[0]).toEqual({ x: 0, y: 10 });
    expect(zero[zero.length - 1]).toEqual({ x: 400, y: 14 });
    expect(curve(tables[0]!, 2)[0]!.y).toBeCloseTo(12, 10);
  });

  const child = { dob: "2026-01-01", sex: "female" as const };
  const vitals = [
    {
      id: "b",
      measured_at: "2026-04-11T02:00:00Z", // day 100
      weight_g: 12_100,
      length_cm: 60,
      height_cm: null,
      head_circ_cm: null,
    },
    {
      id: "a",
      measured_at: "2026-01-01T02:00:00Z", // day 0
      weight_g: 10_000,
      length_cm: null,
      height_cm: null,
      head_circ_cm: 35,
    },
  ];

  it("plots and scores weight-for-age in date order", () => {
    const series = buildSeries("weight", child, vitals, (indicator, sex) =>
      tables.filter((table) => table.indicator === indicator && table.sex === sex),
    );
    expect(series.points.map((point) => point.id)).toEqual(["a", "b"]);
    expect(series.points[0]!.scored!.z).toBeCloseTo(0, 10);
    expect(series.points[1]!.ageDays).toBe(100);
    expect(series.points[1]!.scored!.z).toBeCloseTo(1, 10);
    expect(series.curves.map((item) => item.z)).toEqual([-3, -2, 0, 2, 3]);
  });

  it("still plots, unscored, when there is no table", () => {
    const series = buildSeries("weight", child, vitals, () => []);
    expect(series.points).toHaveLength(2);
    expect(series.points.every((point) => point.scored === undefined)).toBe(true);
    expect(series.curves).toEqual([]);
  });

  it("uses only rows that have what the chart needs", () => {
    expect(buildSeries("head", child, vitals, () => []).points.map((p) => p.y)).toEqual([
      35,
    ]);
    const bmiSeries = buildSeries("bmi", child, vitals, () => []);
    expect(bmiSeries.points).toHaveLength(1);
    expect(bmiSeries.points[0]!.y).toBeCloseTo(12.1 / 0.36, 6);
    const wfl = buildSeries("weight_stature", child, vitals, () => []);
    expect(wfl.mode).toBe("length");
    expect(wfl.xAxis).toBe("size");
    expect(wfl.points[0]!.x).toBe(60);
  });

  it("uses the Manila calendar day of a measurement for age", () => {
    const lateEvening = [{ ...vitals[1]!, id: "c", measured_at: "2026-01-01T17:30:00Z" }];
    // 17:30 UTC is 01:30 the next day in Manila.
    expect(buildSeries("weight", child, lateEvening, () => []).points[0]!.ageDays).toBe(
      1,
    );
  });
});

describe("growth reference loader", () => {
  async function fixture(signed: boolean, tableCsv: string) {
    const root = await mkdtemp(path.join(tmpdir(), "growth-"));
    await writeFile(
      path.join(root, "SIGNOFF.json"),
      JSON.stringify(
        signed
          ? [
              {
                dataset: "growth/who-0-5",
                version: "TEST",
                reviewedBy: "Synthetic Fixture",
                reviewedOn: "2026-01-01",
              },
            ]
          : [],
      ),
    );
    const folder = path.join(root, "growth", "who-0-5");
    await mkdir(folder, { recursive: true });
    await writeFile(
      path.join(folder, "manifest.json"),
      JSON.stringify({
        id: "who-0-5",
        version: "TEST",
        source: "SYNTHETIC TEST DATA — NOT FOR CLINICAL USE",
        tables: [
          {
            indicator: "weight_for_age",
            sex: "female",
            xUnit: "day",
            file: "wfa-girls.csv",
          },
        ],
      }),
    );
    await writeFile(path.join(folder, "wfa-girls.csv"), tableCsv);
    return root;
  }
  const goodCsv = "x,L,M,S\n0,1,10,0.1\n100,1,11,0.1\n";

  it("refuses tables without a sign-off entry, even when the files exist", async () => {
    const data = await loadGrowthData(await fixture(false, goodCsv));
    expect(data.tables).toEqual([]);
    expect(data.missing).toContainEqual({
      dataset: "growth/who-0-5",
      reason: "not_signed_off",
    });
  });

  it("loads a signed-off dataset", async () => {
    const data = await loadGrowthData(await fixture(true, goodCsv));
    expect(tablesFor(data, "weight_for_age", "female")).toHaveLength(1);
    expect(tablesFor(data, "weight_for_age", "male")).toHaveLength(0);
    expect(data.sources[0]!.reviewedBy).toBe("Synthetic Fixture");
  });

  it("rejects malformed tables", async () => {
    for (const bad of [
      "age,L,M,S\n0,1,10,0.1\n1,1,10,0.1\n",
      "x,L,M,S\n0,1,10,0.1\n0,1,11,0.1\n",
      "x,L,M,S\n0,1,-10,0.1\n1,1,10,0.1\n",
      "x,L,M,S\n0,1,ten,0.1\n1,1,10,0.1\n",
    ]) {
      const data = await loadGrowthData(await fixture(true, bad));
      expect(data.tables).toEqual([]);
      expect(data.missing).toContainEqual({
        dataset: "growth/who-0-5",
        reason: "file_invalid",
      });
    }
  });
});

/**
 * PRD 3.5 acceptance test. When a growth dataset is signed off, its
 * `checks.csv` (example values published by WHO) must exist and every row
 * must match. Until then this confirms the app is not using any table.
 */
describe("signed-off growth datasets match their published check values", () => {
  it("runs every check row of every signed-off dataset", async () => {
    const data = await loadGrowthData();
    for (const dataset of GROWTH_DATASETS) {
      const source = data.sources.find((item) => item.dataset === dataset);
      if (!source) {
        expect(data.missing.map((item) => item.dataset)).toContain(dataset);
        continue;
      }
      const file = path.join(REFERENCE_ROOT, ...dataset.split("/"), "checks.csv");
      expect(existsSync(file), `${dataset} is signed off but has no checks.csv`).toBe(
        true,
      );
      const lines = readFileSync(file, "utf8")
        .split(/\r?\n/)
        .filter((line) => line.trim() !== "");
      expect(lines[0]).toBe("indicator,sex,x,value,expected_z");
      expect(lines.length).toBeGreaterThan(1);
      for (const line of lines.slice(1)) {
        const [indicator, sex, x, value, expected] = parseCsvLine(line);
        expect(INDICATORS).toContain(indicator);
        const tables = tablesFor(data, indicator as Indicator, sex as Sex).filter(
          (table) => table.dataset === dataset,
        );
        const result = score(tables, () => Number(x), Number(value));
        expect(result, line).toBeDefined();
        expect(Math.abs(result!.z - Number(expected)), line).toBeLessThanOrEqual(0.01);
      }
    }
  });
});

describe("GrowthChart", () => {
  afterEach(cleanup);
  it("draws the child's points and labelled reference curves", () => {
    render(
      <GrowthChart
        title="Synthetic chart"
        xLabel="Age (months)"
        yLabel="Weight (kg)"
        points={[
          { x: 1, y: 10, label: "Jan 1, 2026: 10.00" },
          { x: 3, y: 11, label: "Mar 1, 2026: 11.00" },
        ]}
        curves={[
          {
            label: "0",
            points: [
              { x: 0, y: 9.5 },
              { x: 2, y: 10.5 },
              { x: 4, y: 11.5 },
            ],
          },
        ]}
      />,
    );
    expect(screen.getByRole("img", { name: "Synthetic chart" })).toBeInTheDocument();
    expect(screen.getAllByTestId("reference-curve")).toHaveLength(1);
    expect(screen.getByText("Jan 1, 2026: 10.00")).toBeInTheDocument();
    expect(screen.getByText(/reference z-scores/)).toBeInTheDocument();
  });

  it("says so when there are no reference curves", () => {
    render(
      <GrowthChart
        title="Synthetic chart"
        xLabel="Age (months)"
        yLabel="Weight (kg)"
        points={[{ x: 1, y: 10, label: "only point" }]}
        curves={[]}
      />,
    );
    expect(screen.queryAllByTestId("reference-curve")).toHaveLength(0);
    expect(
      screen.getByText("Measurements only. No reference curves."),
    ).toBeInTheDocument();
  });
});
