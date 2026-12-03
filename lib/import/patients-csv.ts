import type { StringKey } from "@/lib/i18n";
import { normalizePhMobile } from "@/lib/phone";
import { isIsoDate } from "@/lib/time";

/**
 * Reads a clinic's patient list from a CSV file (saved from Excel or Google
 * Sheets). Pure: it only checks and tidies; saving is done by the
 * `import_patients` database function. Nothing here is logged.
 */
export const IMPORT_COLUMNS = [
  "first_name",
  "middle_name",
  "last_name",
  "sex",
  "date_of_birth",
  "guardian_name",
  "relationship",
  "mobile",
  "email",
] as const;
type Column = (typeof IMPORT_COLUMNS)[number];
const REQUIRED: readonly Column[] = [
  "first_name",
  "last_name",
  "sex",
  "date_of_birth",
  "guardian_name",
  "relationship",
];

export const IMPORT_MAX_ROWS = 500;
export const IMPORT_MAX_BYTES = 1024 * 1024;

export type ImportRow = {
  firstName: string;
  middleName: string | null;
  lastName: string;
  sex: "male" | "female";
  dob: string;
  guardianName: string;
  relationship: string;
  mobile: string | null;
  email: string | null;
};

export type ImportProblem = {
  /** Line in the file, counting the header as line 1. 0 = the file as a whole. */
  line: number;
  column?: Column;
  message: StringKey;
};

export type ImportResult = { rows: ImportRow[]; problems: ImportProblem[] };

/** Split CSV text into records. Handles quotes, commas and line breaks inside quotes. */
export function parseCsv(text: string): string[][] {
  const records: string[][] = [];
  let record: string[] = [];
  let field = "";
  let quoted = false;
  const source = text.replace(/^﻿/, "");
  for (let i = 0; i < source.length; i++) {
    const char = source[i]!;
    if (quoted) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") {
      record.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && source[i + 1] === "\n") i++;
      record.push(field);
      records.push(record);
      record = [];
      field = "";
    } else field += char;
  }
  if (field !== "" || record.length > 0) {
    record.push(field);
    records.push(record);
  }
  return records.filter((cells) => cells.some((cell) => cell.trim() !== ""));
}

const SEX: Record<string, "male" | "female"> = {
  m: "male",
  male: "male",
  boy: "male",
  f: "female",
  female: "female",
  girl: "female",
};

const LIMITS: Partial<Record<Column, number>> = {
  first_name: 80,
  middle_name: 80,
  last_name: 80,
  guardian_name: 160,
  relationship: 40,
};

export function parsePatientsCsv(text: string, today: string): ImportResult {
  const problems: ImportProblem[] = [];
  const records = parseCsv(text);
  const header = (records[0] ?? []).map((cell) =>
    cell.trim().toLowerCase().replace(/\s+/g, "_"),
  );
  const missing = REQUIRED.filter((column) => !header.includes(column));
  if (records.length === 0 || missing.length > 0)
    return { rows: [], problems: [{ line: 0, message: "import.errors.header" }] };
  if (records.length - 1 > IMPORT_MAX_ROWS)
    return { rows: [], problems: [{ line: 0, message: "import.errors.tooManyRows" }] };
  if (records.length === 1)
    return { rows: [], problems: [{ line: 0, message: "import.errors.empty" }] };

  const rows: ImportRow[] = [];
  const seen = new Set<string>();
  records.slice(1).forEach((cells, index) => {
    const line = index + 2;
    const get = (column: Column) => (cells[header.indexOf(column)] ?? "").trim();
    const before = problems.length;
    const problem = (column: Column, message: StringKey) =>
      problems.push({ line, column, message });

    for (const column of REQUIRED)
      if (get(column) === "") problem(column, "errors.required");
    for (const [column, max] of Object.entries(LIMITS) as [Column, number][])
      if (get(column).length > max) problem(column, "errors.tooLong");

    const sex = SEX[get("sex").toLowerCase()];
    if (get("sex") !== "" && !sex) problem("sex", "import.errors.sex");

    const dob = get("date_of_birth");
    if (dob !== "" && !isIsoDate(dob)) problem("date_of_birth", "import.errors.date");
    else if (dob > today) problem("date_of_birth", "import.errors.dobFuture");

    const rawMobile = get("mobile");
    const mobile = rawMobile === "" ? null : normalizePhMobile(rawMobile);
    if (rawMobile !== "" && !mobile) problem("mobile", "errors.mobile");

    const email = get("email").toLowerCase();
    if (email !== "" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      problem("email", "errors.email");

    const key = `${get("first_name")}|${get("last_name")}|${dob}`.toLowerCase();
    if (seen.has(key)) problems.push({ line, message: "import.errors.duplicate" });
    seen.add(key);

    if (problems.length === before && sex)
      rows.push({
        firstName: get("first_name"),
        middleName: get("middle_name") || null,
        lastName: get("last_name"),
        sex,
        dob,
        guardianName: get("guardian_name"),
        relationship: get("relationship"),
        mobile,
        email: email || null,
      });
  });
  return { rows, problems };
}
