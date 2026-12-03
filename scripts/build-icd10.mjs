#!/usr/bin/env node
/**
 * Turns WHO's official ICD-10 download into the CSV the app reads.
 *
 *   1. Download "ICD-10 2019 version, plain text tabular" from
 *      https://icdcdn.who.int/icd10/index.html and unzip it.
 *   2. node scripts/build-icd10.mjs <path to CODES.TXT> 2019
 *
 * Writes reference-data/icd10/icd10-<version>.csv. Codes and titles are
 * copied exactly as WHO publishes them; nothing is typed by hand. Only
 * entries WHO marks as valid for coding (terminal nodes) are kept.
 * Field meanings follow https://icdcdn.who.int/icd10/metainfo.html:
 * field 2 = T for a terminal node, field 8 = code with the dot,
 * field 10 = title.
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";

const [, , input, version] = process.argv;
if (!input || !/^[A-Za-z0-9._-]+$/.test(version ?? "")) {
  process.stderr.write("Usage: node scripts/build-icd10.mjs <CODES.TXT> <version>\n");
  process.exit(1);
}

// WHO says the files are "extended ASCII".
const lines = readFileSync(input, "latin1")
  .split(/\r?\n/)
  .filter((line) => line.trim() !== "");
const separator = [";", "\t", "|"].find(
  (candidate) => (lines[0] ?? "").split(candidate).length >= 10,
);
if (!separator) {
  process.stderr.write("Could not find 10 or more fields per line in this file.\n");
  process.exit(1);
}

const quote = (text) => `"${text.replaceAll('"', '""')}"`;
const rows = ["code,description"];
const seen = new Set();
for (const [index, line] of lines.entries()) {
  const fields = line.split(separator).map((field) => field.trim());
  const terminal = fields[1];
  const code = fields[7];
  const title = fields[9];
  if (
    !["T", "N"].includes(terminal) ||
    !/^[A-Z][0-9]{2}(\.[0-9A-Z]{1,3})?$/.test(code) ||
    !title
  ) {
    process.stderr.write(
      `Line ${index + 1} does not look like a WHO CODES.TXT row. Nothing written.\n`,
    );
    process.exit(1);
  }
  if (terminal !== "T" || seen.has(code)) continue;
  seen.add(code);
  rows.push(`${code},${quote(title)}`);
}

const output = path.join("reference-data", "icd10", `icd10-${version}.csv`);
writeFileSync(output, `${rows.join("\n")}\n`, "utf8");
process.stdout.write(`${rows.length - 1} codes written to ${output}\n`);
