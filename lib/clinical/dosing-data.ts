import { readFile } from "node:fs/promises";
import path from "node:path";

import { z } from "zod";

import type { DosingRule } from "@/lib/clinical/dosing";
import { latestSignOff, REFERENCE_ROOT } from "@/lib/clinical/reference";

const positive = z.number().positive().max(1_000_000);

const ruleSchema = z
  .object({
    id: z.string().regex(/^[A-Za-z0-9_-]{1,60}$/),
    genericName: z.string().min(1).max(160),
    indication: z.string().max(300).optional(),
    route: z.string().max(60).optional(),
    basis: z.enum(["per_dose", "per_day"]),
    mgPerKgMin: positive,
    mgPerKgMax: positive,
    dosesPerDay: z.array(z.number().int().min(1).max(24)).min(1),
    maxMgPerDose: positive.nullable(),
    maxMgPerDay: positive.nullable(),
    minAgeDays: z.number().int().min(0).max(40_000).nullable(),
    notes: z.string().max(1000).optional(),
  })
  .refine((rule) => rule.mgPerKgMax >= rule.mgPerKgMin, "max below min");

export const dosingFileSchema = z
  .object({
    version: z.string().regex(/^[A-Za-z0-9._-]+$/),
    source: z.string().min(1),
    rules: z.array(ruleSchema).min(1),
  })
  .refine(
    (file) => new Set(file.rules.map((rule) => rule.id)).size === file.rules.length,
    "duplicate rule id",
  );

export type DosingData =
  | {
      available: true;
      version: string;
      source: string;
      reviewedBy: string;
      rules: DosingRule[];
    }
  | { available: false; reason: "not_signed_off" | "file_missing" | "file_invalid" };

async function readDosing(root: string): Promise<DosingData> {
  const signOff = await latestSignOff("dosing", root);
  if (!signOff) return { available: false, reason: "not_signed_off" };
  if (!/^[A-Za-z0-9._-]+$/.test(signOff.version))
    return { available: false, reason: "file_invalid" };
  let raw: string;
  try {
    raw = await readFile(
      path.join(root, "dosing", `rules-${signOff.version}.json`),
      "utf8",
    );
  } catch {
    return { available: false, reason: "file_missing" };
  }
  try {
    const parsed = dosingFileSchema.safeParse(JSON.parse(raw));
    if (!parsed.success || parsed.data.version !== signOff.version)
      return { available: false, reason: "file_invalid" };
    return {
      available: true,
      version: parsed.data.version,
      source: parsed.data.source,
      reviewedBy: signOff.reviewedBy,
      rules: parsed.data.rules,
    };
  } catch {
    return { available: false, reason: "file_invalid" };
  }
}

const cache = new Map<string, Promise<DosingData>>();

/** Signed-off dosing rules, or why they cannot be used. */
export function loadDosingRules(root: string = REFERENCE_ROOT): Promise<DosingData> {
  let result = cache.get(root);
  if (!result) {
    result = readDosing(root);
    cache.set(root, result);
  }
  return result;
}
