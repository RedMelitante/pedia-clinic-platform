import {
  ageInDays,
  ageInTableUnit,
  bmi,
  curve,
  CURVE_Z_SCORES,
  DAYS_PER_MONTH,
  score,
  type GrowthTable,
  type Indicator,
  type Scored,
  type Sex,
} from "@/lib/clinical/growth";
import { manilaIsoDate } from "@/lib/time";

export const CHART_KINDS = [
  "weight",
  "stature",
  "weight_stature",
  "bmi",
  "head",
] as const;
export type ChartKind = (typeof CHART_KINDS)[number];

export type Measurement = {
  id: string;
  measured_at: string;
  weight_g: number | null;
  length_cm: number | null;
  height_cm: number | null;
  head_circ_cm: number | null;
};

export type SeriesPoint = {
  id: string;
  date: string;
  ageDays: number;
  /** Position on the chart's x-axis: age in months, or centimetres. */
  x: number;
  y: number;
  scored?: Scored;
};

export type Series = {
  kind: ChartKind;
  /** "age" charts use months on the x-axis; "size" charts use centimetres. */
  xAxis: "age" | "size";
  /** For weight-for-length/height: which of the two the points use. */
  mode?: "length" | "height";
  points: SeriesPoint[];
  curves: { z: number; points: { x: number; y: number }[] }[];
};

type TablePicker = (indicator: Indicator, sex: Sex) => GrowthTable[];

function toDisplayX(table: GrowthTable, x: number): number {
  return table.xUnit === "day" ? x / DAYS_PER_MONTH : x;
}

/**
 * Turn a child's vitals into one chart's points, each scored against the
 * signed-off tables when there are any, plus the reference curves to draw.
 * With no tables the points are still returned, unscored.
 */
export function buildSeries(
  kind: ChartKind,
  child: { dob: string; sex: Sex },
  measurements: readonly Measurement[],
  tablesFor: TablePicker,
): Series {
  const rows = [...measurements].sort((a, b) =>
    a.measured_at.localeCompare(b.measured_at),
  );
  const withAge = rows.map((row) => {
    const date = manilaIsoDate(row.measured_at);
    return { row, date, ageDays: ageInDays(child.dob, date) };
  });

  let mode: Series["mode"];
  if (kind === "weight_stature") {
    const latest = [...withAge]
      .reverse()
      .find(
        ({ row }) => row.weight_g !== null && (row.length_cm ?? row.height_cm) !== null,
      );
    mode = latest && latest.row.length_cm === null ? "height" : "length";
  }

  const indicator: Indicator =
    kind === "weight"
      ? "weight_for_age"
      : kind === "stature"
        ? "length_height_for_age"
        : kind === "bmi"
          ? "bmi_for_age"
          : kind === "head"
            ? "head_circ_for_age"
            : mode === "height"
              ? "weight_for_height"
              : "weight_for_length";
  const tables = tablesFor(indicator, child.sex);
  const xAxis = kind === "weight_stature" ? "size" : "age";

  const points: SeriesPoint[] = [];
  for (const { row, date, ageDays } of withAge) {
    if (ageDays < 0) continue;
    const stature = row.length_cm ?? row.height_cm;
    let y: number | null = null;
    let size: number | null = null;
    if (kind === "weight") y = row.weight_g === null ? null : row.weight_g / 1000;
    else if (kind === "stature") y = stature;
    else if (kind === "head") y = row.head_circ_cm;
    else if (kind === "bmi")
      y = row.weight_g !== null && stature !== null ? bmi(row.weight_g, stature) : null;
    else {
      size = mode === "height" ? row.height_cm : row.length_cm;
      y = row.weight_g !== null && size !== null ? row.weight_g / 1000 : null;
    }
    if (y === null) continue;
    const x = xAxis === "age" ? ageDays / DAYS_PER_MONTH : size!;
    const scored = score(
      tables,
      (unit) => (unit === "cm" ? size! : ageInTableUnit(ageDays, unit)),
      y,
    );
    points.push({ id: row.id, date, ageDays, x, y, scored });
  }

  // Draw curves from the table that covers the most recent point (or the first table).
  const lastX = points[points.length - 1];
  const table =
    tables.find((candidate) => {
      if (!lastX) return false;
      const x =
        candidate.xUnit === "cm"
          ? lastX.x
          : ageInTableUnit(lastX.ageDays, candidate.xUnit);
      const first = candidate.rows[0]!;
      const last = candidate.rows[candidate.rows.length - 1]!;
      return x >= first.x && x <= last.x;
    }) ?? tables[0];
  const curves = table
    ? CURVE_Z_SCORES.map((z) => ({
        z,
        points: curve(table, z).map((point) => ({
          x: toDisplayX(table, point.x),
          y: point.y,
        })),
      }))
    : [];

  return { kind, xAxis, mode, points, curves };
}
