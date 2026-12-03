# Clinical Reference Data — Rules

This software shows growth percentiles, vaccine due dates and dose suggestions to doctors. Wrong data can harm a child. So:

1. **All clinical reference data lives in `reference-data/` as files**, never hard-coded in components.
2. **Every dataset has a sign-off entry below** (who reviewed it, which version, when). Code must refuse to use a dataset without a sign-off entry in `reference-data/SIGNOFF.json`.
3. **Claude Code must not create clinical values from memory.** It may write loaders, formats, validators and tests, and placeholder files clearly marked `PLACEHOLDER — NOT FOR CLINICAL USE`.
4. Datasets are **versioned**. When a schedule changes, add a new version; old records keep pointing at the version used.
5. The doctor always has the final say: forecasts and dose suggestions are suggestions, shown with their source.

## Datasets needed

| Dataset | Folder | Source to obtain | Format | Status |
|---|---|---|---|---|
| WHO Child Growth Standards 0–5 y (LMS tables: weight-for-age, length/height-for-age, weight-for-length/height, BMI-for-age, head circumference-for-age) | `reference-data/growth/who-0-5/` | WHO website (official downloadable tables) | CSV | Draft added, not signed off |
| WHO Growth Reference 5–19 y (height-for-age, BMI-for-age, weight-for-age to 10 y) | `reference-data/growth/who-5-19/` | WHO website | CSV | Draft added, not signed off |
| Preterm growth charts | `reference-data/growth/preterm/` | To be chosen by advising pediatrician (check licensing) | CSV | Not decided |
| DOH Expanded Program on Immunization schedule | `reference-data/immunization/doh-epi/` | DOH official issuance | JSON (see format below) | Draft from secondary sources, not signed off |
| PPS / PIDSP / PFV Childhood Immunization Schedule (latest year) | `reference-data/immunization/pps-pidsp/` | Official PPS/PIDSP publication | JSON | Draft added, not signed off |
| ICD-10 codes | `reference-data/icd10/` | WHO / DOH-adopted ICD-10 list | CSV | Not added |
| Drug list (generic names, forms, strengths) | `reference-data/drugs/` | Philippine National Formulary / FDA registered products | CSV | Not added |
| Pediatric dosing rules (mg/kg, max doses) | `reference-data/dosing/` | Pediatrician-approved references | JSON | Two draft rules, not signed off |

Drafts wait for the pediatrician's corrections on `docs/REFERENCE_DATA_REVIEW.md`. A draft is copied from a named source, never typed from memory, says DRAFT in its `source`, and has no sign-off entry, so the app ignores it.

## Immunization schedule format (finalised in M6)

The full rules are in `reference-data/immunization/README.md`. Files are named `schedule-<version>.json`. The top level also needs `"overdueGraceDays"` (chosen by the pediatrician).

```json
{
  "id": "pps-pidsp",
  "version": "YYYY",
  "source": "Full citation of the official document",
  "vaccines": [
    {
      "code": "EXAMPLE",
      "name": "Example vaccine",
      "doses": [
        {
          "label": "Dose 1",
          "minAgeDays": 0,
          "recommendedAgeDays": 0,
          "maxAgeDays": null,
          "minIntervalFromPreviousDays": null
        }
      ],
      "notes": "Catch-up and special-case notes from the source"
    }
  ]
}
```

## Sign-off file (`reference-data/SIGNOFF.json`)
```json
[
  {
    "dataset": "immunization/pps-pidsp",
    "version": "YYYY",
    "reviewedBy": "Name, MD, DPPS",
    "reviewedOn": "YYYY-MM-DD",
    "notes": ""
  }
]
```
