# Pediatric dosing rules

**Status: draft added, not signed off.** `rules-2026-draft1.json` holds two draft rules for the pediatrician to correct and extend (review sheet: `docs/REFERENCE_DATA_REVIEW.md`). Until rules are signed off, the dose helper is switched off and says so. Doctors type the dose themselves.

## File

`rules-<version>.json`:

```json
{
  "version": "YYYY.N",
  "source": "Full citation of the reference(s) the pediatrician approved",
  "rules": [
    {
      "id": "example-oral",
      "genericName": "Example drug",
      "indication": "As worded in the source",
      "route": "oral",
      "basis": "per_dose",
      "mgPerKgMin": 0,
      "mgPerKgMax": 0,
      "dosesPerDay": [0],
      "maxMgPerDose": null,
      "maxMgPerDay": null,
      "minAgeDays": null,
      "notes": "Cautions from the source"
    }
  ]
}
```

- `basis`: `per_dose` if the mg/kg figures are for one dose, `per_day` if they are for the whole day (then divided by the number of doses).
- `dosesPerDay`: the allowed numbers of doses in a day.
- Maximums may be `null` when the source gives none.
- The zeros above are blanks to fill in from the source. Do not type values from memory.

## What the helper does (`lib/clinical/dosing.ts`)

It multiplies mg/kg by the weight recorded on the prescription, applies the maximums, and shows every step. It never fills in the dose box: the doctor reads the working and writes the dose.

Not supported yet: rules by age band or body surface area, loading doses, renal adjustment, and converting mg to mL for a given strength.

## Sign-off

Add an entry to `reference-data/SIGNOFF.json` with `"dataset": "dosing"` and the same `"version"`.
