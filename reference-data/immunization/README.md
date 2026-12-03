# Immunization schedules

**Status: drafts added, not signed off.** `schedule-2026-draft1.json` in each folder is a draft for the pediatrician to correct (review sheet: `docs/REFERENCE_DATA_REVIEW.md`). Until a schedule is signed off, the app records doses but cannot say which doses are due, overdue or upcoming, and it says so on screen.

## Folders

- `doh-epi/` — DOH Expanded Program on Immunization schedule
- `pps-pidsp/` — PPS / PIDSP / PFV Childhood Immunization Schedule

## File

One JSON file per version in the schedule's folder, named `schedule-<version>.json`:

```json
{
  "id": "pps-pidsp",
  "version": "YYYY",
  "source": "Full citation of the official document",
  "overdueGraceDays": 0,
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

- `id` must match the folder name. `version` must match the file name and the sign-off entry.
- `overdueGraceDays`: how many days after the recommended date a dose is shown as overdue rather than due. The pediatrician chooses this.
- `code`: short code, letters, digits, `-` or `_`. Use the same code in both schedules for the same vaccine, so one recorded dose counts in both.
- Ages are in days from birth. `maxAgeDays` and `minIntervalFromPreviousDays` may be `null`.
- All numbers must come from the official document. Do not type them from memory.

## What the forecaster does with it (`lib/clinical/immunization.ts`)

- Recorded doses are matched to schedule doses in date order.
- A dose given before `minAgeDays`, or sooner than `minIntervalFromPreviousDays` after the previous valid dose, does not count and is flagged for the doctor.
- The next dose is **upcoming** before its recommended date, **due** from that date, and **overdue** after `overdueGraceDays` more days.
- A late dose pushes the following doses later by their minimum interval (catch-up).
- A dose not given by `maxAgeDays` is listed as past its maximum age.

Not supported yet (needs the pediatrician's decision on how to express them): rules that depend on the product used, on the number of earlier doses, on the season or year, on risk groups, and any grace period for early doses.

## Sign-off

Add an entry to `reference-data/SIGNOFF.json` with `"dataset": "immunization/pps-pidsp"` (or `"immunization/doh-epi"`) and the same `"version"`. Without it the app refuses the schedule (`lib/clinical/immunization-data.ts`).
