/**
 * Growth calculations from LMS reference tables (docs/ARCHITECTURE.md §5).
 * Pure functions only. No reference values live here: L, M and S always come
 * from signed-off files in `reference-data/growth/` (docs/CLINICAL_DATA.md).
 */
export type Lms = { L: number; M: number; S: number };
export type LmsRow = Lms & { x: number };

/** Days per month used when a table is indexed by month (365.25 / 12). */
export const DAYS_PER_MONTH = 30.4375;

/** The measurement at a given z-score: the inverse of the LMS formula. */
export function valueFromZ(z: number, { L, M, S }: Lms): number {
  return L === 0 ? M * Math.exp(S * z) : M * Math.pow(1 + L * S * z, 1 / L);
}

/**
 * z-score of a measurement by the LMS method, with the adjustment for
 * results beyond ±3 described in the WHO growth standards documentation:
 * past ±3 the score moves in steps equal to the distance between the ±2
 * and ±3 values. For symmetric tables (L = 1) both give the same result.
 */
export function zScoreFromLms(value: number, lms: Lms): number {
  const { L, M, S } = lms;
  if (!(value > 0) || !(M > 0) || !(S > 0)) return Number.NaN;
  const z = L === 0 ? Math.log(value / M) / S : (Math.pow(value / M, L) - 1) / (L * S);
  if (z > 3) {
    const sd3 = valueFromZ(3, lms);
    return 3 + (value - sd3) / (sd3 - valueFromZ(2, lms));
  }
  if (z < -3) {
    const sd3 = valueFromZ(-3, lms);
    return -3 + (value - sd3) / (valueFromZ(-2, lms) - sd3);
  }
  return z;
}

/** Standard normal cumulative distribution (Abramowitz and Stegun 26.2.17). */
export function normalCdf(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const density = Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI);
  const tail =
    density *
    t *
    (0.31938153 +
      t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z >= 0 ? 1 - tail : tail;
}

/** Percentile (0–100) for a z-score. */
export function percentileFromZ(z: number): number {
  return normalCdf(z) * 100;
}

/**
 * L, M and S at `x` from a table sorted by x. Uses the exact row when there
 * is one, otherwise a straight line between the two neighbours. Returns
 * undefined outside the table: results are never extrapolated.
 */
export function lmsAt(rows: readonly LmsRow[], x: number): Lms | undefined {
  const first = rows[0];
  const last = rows[rows.length - 1];
  if (!first || !last || x < first.x || x > last.x) return undefined;
  let low = 0;
  let high = rows.length - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (rows[middle]!.x <= x) low = middle;
    else high = middle;
  }
  const a = rows[low]!;
  const b = rows[high]!;
  if (a.x === x || a.x === b.x) return { L: a.L, M: a.M, S: a.S };
  if (b.x === x) return { L: b.L, M: b.M, S: b.S };
  const share = (x - a.x) / (b.x - a.x);
  return {
    L: a.L + (b.L - a.L) * share,
    M: a.M + (b.M - a.M) * share,
    S: a.S + (b.S - a.S) * share,
  };
}

/** Body mass index in kg/m² from grams and centimetres. */
export function bmi(weightG: number, heightCm: number): number {
  const metres = heightCm / 100;
  return weightG / 1000 / (metres * metres);
}

/** Whole days between two `YYYY-MM-DD` calendar dates. */
export function ageInDays(dob: string, onDate: string): number {
  return Math.round(
    (Date.parse(`${onDate}T00:00:00Z`) - Date.parse(`${dob}T00:00:00Z`)) / 86_400_000,
  );
}

export const INDICATORS = [
  "weight_for_age",
  "length_height_for_age",
  "weight_for_length",
  "weight_for_height",
  "bmi_for_age",
  "head_circ_for_age",
] as const;
export type Indicator = (typeof INDICATORS)[number];
export type XUnit = "day" | "month" | "cm";
export type Sex = "male" | "female";

export type GrowthTable = {
  dataset: string;
  version: string;
  indicator: Indicator;
  sex: Sex;
  xUnit: XUnit;
  rows: LmsRow[];
};

/** Convert a child's age in days to the unit a table is indexed by. */
export function ageInTableUnit(days: number, xUnit: XUnit): number {
  return xUnit === "month" ? days / DAYS_PER_MONTH : days;
}

export type Scored = { z: number; percentile: number; dataset: string; version: string };

/** Score one measurement against the first table whose range covers `x`. */
export function score(
  tables: readonly GrowthTable[],
  x: (xUnit: XUnit) => number,
  value: number,
): Scored | undefined {
  for (const table of tables) {
    const lms = lmsAt(table.rows, x(table.xUnit));
    if (!lms) continue;
    const z = zScoreFromLms(value, lms);
    if (Number.isNaN(z)) return undefined;
    return {
      z,
      percentile: percentileFromZ(z),
      dataset: table.dataset,
      version: table.version,
    };
  }
  return undefined;
}

export const CURVE_Z_SCORES = [-3, -2, 0, 2, 3] as const;

/** Reference curve points (x in the table's own unit) for one z-score. */
export function curve(
  table: GrowthTable,
  z: number,
  maxPoints = 120,
): { x: number; y: number }[] {
  const step = Math.max(1, Math.ceil(table.rows.length / maxPoints));
  const points: { x: number; y: number }[] = [];
  table.rows.forEach((row, index) => {
    if (index % step === 0 || index === table.rows.length - 1) {
      points.push({ x: row.x, y: valueFromZ(z, row) });
    }
  });
  return points;
}
