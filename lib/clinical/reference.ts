import { readFile } from "node:fs/promises";
import path from "node:path";

import { z } from "zod";

/**
 * Loader for clinical reference data (docs/CLINICAL_DATA.md).
 * A dataset is used only when `reference-data/SIGNOFF.json` has an entry for
 * it. Nothing here contains clinical values: they come only from the files.
 */
const signOffSchema = z.array(
  z.object({
    dataset: z.string().min(1),
    version: z.string().min(1),
    reviewedBy: z.string().min(1),
    reviewedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    notes: z.string().optional(),
  }),
);
export type SignOff = z.infer<typeof signOffSchema>[number];

export const REFERENCE_ROOT = path.join(process.cwd(), "reference-data");

export async function readSignOffs(root: string = REFERENCE_ROOT): Promise<SignOff[]> {
  try {
    const raw = await readFile(path.join(root, "SIGNOFF.json"), "utf8");
    const parsed = signOffSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

/** The most recently reviewed sign-off for a dataset, or undefined when there is none. */
export async function latestSignOff(
  dataset: string,
  root: string = REFERENCE_ROOT,
): Promise<SignOff | undefined> {
  const entries = (await readSignOffs(root)).filter((entry) => entry.dataset === dataset);
  return entries.sort((a, b) => b.reviewedOn.localeCompare(a.reviewedOn))[0];
}

export type Icd10Entry = { code: string; description: string };
export type Icd10List =
  | { available: true; version: string; entries: Icd10Entry[] }
  | { available: false; reason: "not_signed_off" | "file_missing" | "file_invalid" };

/** Split one CSV line, allowing double-quoted fields with commas and "" escapes. */
export function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (quoted) {
      if (char === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (char === '"') quoted = false;
      else current += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") {
      fields.push(current);
      current = "";
    } else current += char;
  }
  fields.push(current);
  return fields.map((field) => field.trim());
}

const cache = new Map<string, Promise<Icd10List>>();

async function readIcd10(root: string): Promise<Icd10List> {
  const signOff = await latestSignOff("icd10", root);
  if (!signOff) return { available: false, reason: "not_signed_off" };
  if (!/^[A-Za-z0-9._-]+$/.test(signOff.version))
    return { available: false, reason: "file_invalid" };

  let raw: string;
  try {
    raw = await readFile(
      path.join(root, "icd10", `icd10-${signOff.version}.csv`),
      "utf8",
    );
  } catch {
    return { available: false, reason: "file_missing" };
  }
  const lines = raw.split(/\r?\n/).filter((line) => line.trim() !== "");
  const header = parseCsvLine(lines[0] ?? "").map((field) => field.toLowerCase());
  if (header[0] !== "code" || header[1] !== "description")
    return { available: false, reason: "file_invalid" };

  const entries: Icd10Entry[] = [];
  for (const line of lines.slice(1)) {
    const [code, description] = parseCsvLine(line);
    if (!code || !description) return { available: false, reason: "file_invalid" };
    entries.push({ code, description });
  }
  return { available: true, version: signOff.version, entries };
}

/** The signed-off ICD-10 list, or why it cannot be used. */
export function loadIcd10(root: string = REFERENCE_ROOT): Promise<Icd10List> {
  let result = cache.get(root);
  if (!result) {
    result = readIcd10(root);
    cache.set(root, result);
  }
  return result;
}

/** Case-insensitive search by code prefix or words in the description. */
export function searchIcd10(
  entries: Icd10Entry[],
  query: string,
  limit = 20,
): Icd10Entry[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const matches: Icd10Entry[] = [];
  for (const entry of entries) {
    const code = entry.code.toLowerCase();
    const description = entry.description.toLowerCase();
    if (words.every((word) => code.startsWith(word) || description.includes(word))) {
      matches.push(entry);
      if (matches.length >= limit) break;
    }
  }
  return matches;
}
