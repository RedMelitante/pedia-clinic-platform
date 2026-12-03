import { readFile } from "node:fs/promises";
import path from "node:path";

import { z } from "zod";

import {
  INDICATORS,
  type GrowthTable,
  type Indicator,
  type LmsRow,
  type Sex,
} from "@/lib/clinical/growth";
import { latestSignOff, parseCsvLine, REFERENCE_ROOT } from "@/lib/clinical/reference";

/** Growth datasets, in the order they are tried for a measurement. */
export const GROWTH_DATASETS = ["growth/who-0-5", "growth/who-5-19"] as const;

const manifestSchema = z.object({
  id: z.string().min(1),
  version: z.string().min(1),
  source: z.string().min(1),
  tables: z
    .array(
      z.object({
        indicator: z.enum(INDICATORS),
        sex: z.enum(["male", "female"]),
        xUnit: z.enum(["day", "month", "cm"]),
        file: z.string().regex(/^[A-Za-z0-9._-]+\.csv$/),
      }),
    )
    .min(1),
});

export type GrowthData = {
  tables: GrowthTable[];
  /** Datasets that could not be used, and why (shown to staff, never hidden). */
  missing: {
    dataset: string;
    reason: "not_signed_off" | "file_missing" | "file_invalid";
  }[];
  sources: { dataset: string; version: string; source: string; reviewedBy: string }[];
};

function parseTable(raw: string): LmsRow[] | undefined {
  const lines = raw.split(/\r?\n/).filter((line) => line.trim() !== "");
  const header = parseCsvLine(lines[0] ?? "").map((field) => field.toLowerCase());
  if (header.join(",") !== "x,l,m,s") return undefined;
  const rows: LmsRow[] = [];
  for (const line of lines.slice(1)) {
    const [x, L, M, S] = parseCsvLine(line).map(Number);
    if (
      x === undefined ||
      L === undefined ||
      M === undefined ||
      S === undefined ||
      ![x, L, M, S].every(Number.isFinite) ||
      M <= 0 ||
      S <= 0
    )
      return undefined;
    const previous = rows[rows.length - 1];
    if (previous && x <= previous.x) return undefined;
    rows.push({ x, L, M, S });
  }
  return rows.length >= 2 ? rows : undefined;
}

async function readGrowthData(root: string): Promise<GrowthData> {
  const result: GrowthData = { tables: [], missing: [], sources: [] };
  for (const dataset of GROWTH_DATASETS) {
    const signOff = await latestSignOff(dataset, root);
    if (!signOff) {
      result.missing.push({ dataset, reason: "not_signed_off" });
      continue;
    }
    const folder = path.join(root, ...dataset.split("/"));
    let manifest: z.infer<typeof manifestSchema>;
    try {
      const parsed = manifestSchema.safeParse(
        JSON.parse(await readFile(path.join(folder, "manifest.json"), "utf8")),
      );
      if (!parsed.success || parsed.data.version !== signOff.version) {
        result.missing.push({ dataset, reason: "file_invalid" });
        continue;
      }
      manifest = parsed.data;
    } catch {
      result.missing.push({ dataset, reason: "file_missing" });
      continue;
    }

    const tables: GrowthTable[] = [];
    let problem: "file_missing" | "file_invalid" | undefined;
    for (const entry of manifest.tables) {
      let raw: string;
      try {
        raw = await readFile(path.join(folder, entry.file), "utf8");
      } catch {
        problem = "file_missing";
        break;
      }
      const rows = parseTable(raw);
      if (!rows) {
        problem = "file_invalid";
        break;
      }
      tables.push({
        dataset,
        version: manifest.version,
        indicator: entry.indicator,
        sex: entry.sex,
        xUnit: entry.xUnit,
        rows,
      });
    }
    // A dataset is used whole or not at all.
    if (problem) {
      result.missing.push({ dataset, reason: problem });
      continue;
    }
    result.tables.push(...tables);
    result.sources.push({
      dataset,
      version: manifest.version,
      source: manifest.source,
      reviewedBy: signOff.reviewedBy,
    });
  }
  return result;
}

const cache = new Map<string, Promise<GrowthData>>();

/** All signed-off growth tables. Unsigned or broken datasets are listed in `missing`. */
export function loadGrowthData(root: string = REFERENCE_ROOT): Promise<GrowthData> {
  let result = cache.get(root);
  if (!result) {
    result = readGrowthData(root);
    cache.set(root, result);
  }
  return result;
}

export function tablesFor(
  data: GrowthData,
  indicator: Indicator,
  sex: Sex,
): GrowthTable[] {
  return data.tables.filter(
    (table) => table.indicator === indicator && table.sex === sex,
  );
}
