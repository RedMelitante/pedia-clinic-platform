import { readFile } from "node:fs/promises";
import path from "node:path";

import { z } from "zod";

import type { Schedule } from "@/lib/clinical/immunization";
import { latestSignOff, REFERENCE_ROOT } from "@/lib/clinical/reference";

export const SCHEDULE_DATASETS = [
  "immunization/doh-epi",
  "immunization/pps-pidsp",
] as const;

const days = z.number().int().min(0).max(40_000);

const doseSchema = z
  .object({
    label: z.string().min(1).max(40),
    minAgeDays: days,
    recommendedAgeDays: days,
    maxAgeDays: days.nullable(),
    minIntervalFromPreviousDays: days.nullable(),
  })
  .refine(
    (dose) => dose.recommendedAgeDays >= dose.minAgeDays,
    "recommended before minimum",
  )
  .refine(
    (dose) => dose.maxAgeDays === null || dose.maxAgeDays >= dose.recommendedAgeDays,
    "maximum before recommended",
  );

export const scheduleSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/),
    version: z.string().regex(/^[A-Za-z0-9._-]+$/),
    source: z.string().min(1),
    overdueGraceDays: days,
    vaccines: z
      .array(
        z.object({
          code: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/),
          name: z.string().min(1).max(120),
          doses: z.array(doseSchema).min(1),
          notes: z.string().optional(),
        }),
      )
      .min(1),
  })
  .refine(
    (schedule) =>
      new Set(schedule.vaccines.map((vaccine) => vaccine.code)).size ===
      schedule.vaccines.length,
    "duplicate vaccine code",
  );

export type ScheduleData = {
  schedules: (Schedule & { reviewedBy: string })[];
  missing: {
    dataset: string;
    reason: "not_signed_off" | "file_missing" | "file_invalid";
  }[];
};

async function readSchedules(root: string): Promise<ScheduleData> {
  const result: ScheduleData = { schedules: [], missing: [] };
  for (const dataset of SCHEDULE_DATASETS) {
    const signOff = await latestSignOff(dataset, root);
    if (!signOff) {
      result.missing.push({ dataset, reason: "not_signed_off" });
      continue;
    }
    if (!/^[A-Za-z0-9._-]+$/.test(signOff.version)) {
      result.missing.push({ dataset, reason: "file_invalid" });
      continue;
    }
    let raw: string;
    try {
      raw = await readFile(
        path.join(root, ...dataset.split("/"), `schedule-${signOff.version}.json`),
        "utf8",
      );
    } catch {
      result.missing.push({ dataset, reason: "file_missing" });
      continue;
    }
    let parsed: ReturnType<typeof scheduleSchema.safeParse>;
    try {
      parsed = scheduleSchema.safeParse(JSON.parse(raw));
    } catch {
      result.missing.push({ dataset, reason: "file_invalid" });
      continue;
    }
    if (
      !parsed.success ||
      parsed.data.version !== signOff.version ||
      `immunization/${parsed.data.id}` !== dataset
    ) {
      result.missing.push({ dataset, reason: "file_invalid" });
      continue;
    }
    result.schedules.push({ ...parsed.data, reviewedBy: signOff.reviewedBy });
  }
  return result;
}

const cache = new Map<string, Promise<ScheduleData>>();

/** Signed-off immunization schedules. Unsigned or broken ones are listed in `missing`. */
export function loadSchedules(root: string = REFERENCE_ROOT): Promise<ScheduleData> {
  let result = cache.get(root);
  if (!result) {
    result = readSchedules(root);
    cache.set(root, result);
  }
  return result;
}

/** Every vaccine named in the loaded schedules, once per code, for pickers. */
export function vaccineOptions(data: ScheduleData): { code: string; name: string }[] {
  const byCode = new Map<string, string>();
  for (const schedule of data.schedules) {
    for (const vaccine of schedule.vaccines) {
      if (!byCode.has(vaccine.code)) byCode.set(vaccine.code, vaccine.name);
    }
  }
  return [...byCode].map(([code, name]) => ({ code, name }));
}
