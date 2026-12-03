# ICD-10 codes

**Status: not added.** Build it from WHO's official download with `node scripts/build-icd10.mjs <CODES.TXT> <version>`; see `docs/REFERENCE_DATA_REVIEW.md` section 4 for the licence question. The app saves diagnoses as the doctor's own text, without a code, until this list is added and signed off.

## What to put here

One CSV file per version, named `icd10-<version>.csv`, for example `icd10-2019.csv`:

```csv
code,description
```

- First line is exactly `code,description`.
- One code per line. Put the description in double quotes if it contains a comma.
- Use the official WHO / DOH-adopted list. Do not type codes from memory.

## Sign-off

Add an entry to `reference-data/SIGNOFF.json` with `"dataset": "icd10"` and the same `"version"` as in the file name. The app refuses to read the file without that entry (see `lib/clinical/reference.ts`).
