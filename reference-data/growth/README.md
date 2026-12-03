# Growth reference tables

**Status: draft added, not signed off.** `who-0-5/` and `who-5-19/` hold the WHO tables, copied by program from WHO's own `anthro` and `anthroplus` packages (see each `manifest.json`). `checks.csv` is still missing. Review sheet: `docs/REFERENCE_DATA_REVIEW.md`. Until the files are signed off, growth charts plot the child's own measurements only, with no reference curves, percentiles or z-scores.

## Folders

- `who-0-5/` — WHO Child Growth Standards, birth to 5 years
- `who-5-19/` — WHO Growth Reference, 5 to 19 years
- `preterm/` — not decided (source and licence to be chosen by the advising pediatrician)

## Files in each folder

`manifest.json`:

```json
{
  "id": "who-0-5",
  "version": "YYYY",
  "source": "Full citation of the official WHO tables and the download date",
  "tables": [
    { "indicator": "weight_for_age", "sex": "female", "xUnit": "day", "file": "wfa-girls.csv" }
  ]
}
```

- `indicator`: `weight_for_age` (kg), `length_height_for_age` (cm), `weight_for_length` (kg by cm), `weight_for_height` (kg by cm), `bmi_for_age` (kg/m²), `head_circ_for_age` (cm)
- `sex`: `male` or `female`
- `xUnit`: what the first column counts: `day` or `month` of age, or `cm` of length/height
- `file`: a CSV in the same folder

Each table CSV, copied from the official WHO LMS tables without rounding:

```csv
x,L,M,S
```

Rows must be in increasing `x`. The app never extrapolates beyond the first and last row.

## Sign-off

Add an entry to `reference-data/SIGNOFF.json` with `"dataset": "growth/who-0-5"` (or `"growth/who-5-19"`) and the same `"version"` as the manifest. Without it the app refuses the dataset (`lib/clinical/growth-data.ts`).

## Checking against WHO values (required before sign-off)

Add `checks.csv` beside the manifest with example values published by WHO:

```csv
indicator,sex,x,value,expected_z
```

`pnpm test` runs every row and fails if a computed z-score differs from `expected_z` by more than 0.01. This is the PRD acceptance test for growth charts.

## Not decided yet (needs the pediatrician)

- Corrected age for preterm babies.
- Whether to adjust a length measured standing, or a height measured lying down. The app currently plots what was recorded and does not adjust.
- Straight-line interpolation between table rows for ages that fall between monthly rows (5 to 19 years).
