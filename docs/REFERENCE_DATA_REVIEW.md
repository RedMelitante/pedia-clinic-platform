# Reference data review sheet for the pediatrician

**Status: DRAFT. Nothing on this sheet is used by the app yet.** Each dataset switches on only when the advising pediatrician's name is added to `reference-data/SIGNOFF.json`.

How to use this sheet: read each table, and in the last column write **OK** or the value it should be. Anything marked **CHECK** is a place where the source was unclear or a choice was made for you. Send the marked-up sheet back and the files will be corrected to match.

No value here was typed from memory. Every number was copied from the source named beside it, on 3 December 2026. Where a source could not be opened, the item is left out and listed under "Still needed".

## 1. Growth charts (WHO)

| Dataset | Covers | Source | Files |
|---|---|---|---|
| WHO Child Growth Standards | Birth to 5 years: weight-for-age, length/height-for-age, BMI-for-age, head circumference-for-age (by day of age); weight-for-length 45 to 110 cm and weight-for-height 65 to 120 cm | WHO's own software package "anthro" (github.com/WorldHealthOrganization/anthro), which holds the official LMS tables | `reference-data/growth/who-0-5/` |
| WHO Growth Reference 2007 | 5 to 19 years: height-for-age and BMI-for-age (to 228 months), weight-for-age (to 120 months) | WHO's own software package "anthroplus" (github.com/WorldHealthOrganization/anthroplus) | `reference-data/growth/who-5-19/` |

The tables were copied by program without rounding or editing (about 16,000 rows), so there is nothing to check row by row. Please decide:

| Question | Draft behaviour | OK / change to |
|---|---|---|
| Use WHO standards for all children from birth to 19 years? | Yes | |
| Children 5 years and older | Monthly table, straight-line interpolation between months | |
| A length measured standing, or a height measured lying down | Plotted as recorded, no 0.7 cm adjustment | |
| Preterm babies | No corrected age and no preterm chart yet | |

Before sign-off, one more file is required: `checks.csv` in each folder, with a few example values from WHO's published z-score tables, so the app's arithmetic is proven against WHO's own numbers. WHO's website could not be opened from the build environment, so this file is not there yet.

## 2. Vaccine schedules

Ages are stored in days. Weeks are 7 days, months are 30.4375 days and years are 365.25 days, rounded to a whole day.

What the app can express today: fixed doses with an earliest age, a recommended age, a latest age and a shortest gap after the previous dose. It cannot yet express rules that depend on the product, on the number of earlier doses, on school grade, on risk groups, or yearly vaccines. Those are listed as "Not encoded" and are **left to the doctor**.

Vaccines in the PPS/PIDSP/PFV 2026 schedule that are **not encoded at all**: rotavirus (depends on product), influenza (yearly), PCV booster (depends on product), PPSV23, MMRV, Td school doses, hepatitis A live vaccine, rabies, meningococcal, cholera, typhoid.

One more thing to decide: combination vaccines. A 5-in-1 or 6-in-1 injection is recorded today as one entry per component (DTP, IPV, Hib, hepatitis B). Tell us if the clinic would rather pick the product once.

### PPS / PIDSP / PFV schedule (private practice)

File: `reference-data/immunization/pps-pidsp/schedule-2026-draft1.json`. Days shown as overdue after the recommended date: **28 (placeholder, the pediatrician chooses)**.

| Vaccine (code) | Dose | Earliest age | Recommended age | Latest age | Shortest gap after previous dose | OK / change to |
|---|---|---|---|---|---|---|
| BCG (`BCG`) | Dose 1 | birth | birth | none | none | |
| Hepatitis B (`HEPB`) | Birth dose | birth | birth | none | none | |
| Hepatitis B (`HEPB`) | Dose 2 | 4 wk (28 d) | 1 mo (30 d) | none | 4 wk (28 d) | |
| Hepatitis B (`HEPB`) | Dose 3 | 24 wk (168 d) | 6 mo (183 d) | none | 8 wk (56 d) | |
| Diphtheria, tetanus, pertussis (DTwP or DTaP combinations) (`DTP`) | Dose 1 | 6 wk (42 d) | 6 wk (42 d) | 7 yr (2557 d) | none | |
| Diphtheria, tetanus, pertussis (DTwP or DTaP combinations) (`DTP`) | Dose 2 | 10 wk (70 d) | 10 wk (70 d) | 7 yr (2557 d) | 4 wk (28 d) | |
| Diphtheria, tetanus, pertussis (DTwP or DTaP combinations) (`DTP`) | Dose 3 | 14 wk (98 d) | 14 wk (98 d) | 7 yr (2557 d) | 4 wk (28 d) | |
| Diphtheria, tetanus, pertussis (DTwP or DTaP combinations) (`DTP`) | Booster 1 | 12 mo (365 d) | 12 mo (365 d) | 7 yr (2557 d) | 6 mo (183 d) | |
| Diphtheria, tetanus, pertussis (DTwP or DTaP combinations) (`DTP`) | Booster 2 | 4 yr (1461 d) | 4 yr (1461 d) | 7 yr (2557 d) | none | |
| Tdap (or Td) for ages 7 to 18 (`TDAP`) | Dose 1 | 7 yr (2557 d) | 7 yr (2557 d) | none | none | |
| Polio (IPV) (`IPV`) | Dose 1 | 6 wk (42 d) | 6 wk (42 d) | none | none | |
| Polio (IPV) (`IPV`) | Dose 2 | 10 wk (70 d) | 10 wk (70 d) | none | 4 wk (28 d) | |
| Polio (IPV) (`IPV`) | Dose 3 | 14 wk (98 d) | 14 wk (98 d) | none | 4 wk (28 d) | |
| Polio (IPV) (`IPV`) | Booster 1 | 12 mo (365 d) | 12 mo (365 d) | none | 6 mo (183 d) | |
| Polio (IPV) (`IPV`) | Booster 2 | 4 yr (1461 d) | 4 yr (1461 d) | none | none | |
| Haemophilus influenzae type b (`HIB`) | Dose 1 | 6 wk (42 d) | 6 wk (42 d) | none | none | |
| Haemophilus influenzae type b (`HIB`) | Dose 2 | 10 wk (70 d) | 10 wk (70 d) | none | 4 wk (28 d) | |
| Haemophilus influenzae type b (`HIB`) | Dose 3 | 14 wk (98 d) | 14 wk (98 d) | none | 4 wk (28 d) | |
| Haemophilus influenzae type b (`HIB`) | Booster | 12 mo (365 d) | 12 mo (365 d) | none | 6 mo (183 d) | |
| Pneumococcal conjugate (`PCV`) | Dose 1 | 6 wk (42 d) | 6 wk (42 d) | none | none | |
| Pneumococcal conjugate (`PCV`) | Dose 2 | 10 wk (70 d) | 10 wk (70 d) | none | 4 wk (28 d) | |
| Pneumococcal conjugate (`PCV`) | Dose 3 | 14 wk (98 d) | 14 wk (98 d) | none | 4 wk (28 d) | |
| Measles (monovalent, or MMR/MR if unavailable) (`MEASLES`) | Dose 1 | 9 mo (274 d) | 9 mo (274 d) | none | none | |
| Measles, mumps, rubella (`MMR`) | Dose 1 | 12 mo (365 d) | 12 mo (365 d) | none | none | |
| Measles, mumps, rubella (`MMR`) | Dose 2 | 12.9 mo (393 d) | 4 yr (1461 d) | none | 4 wk (28 d) | |
| Varicella (`VAR`) | Dose 1 | 12 mo (365 d) | 12 mo (365 d) | none | none | |
| Varicella (`VAR`) | Dose 2 | 12.9 mo (393 d) | 4 yr (1461 d) | none | 4 wk (28 d) | |
| Japanese encephalitis (live) (`JE`) | Dose 1 | 9 mo (274 d) | 9 mo (274 d) | none | none | |
| Japanese encephalitis (live) (`JE`) | Dose 2 | 21 mo (639 d) | 21 mo (639 d) | none | 12 mo (365 d) | |
| Hepatitis A (inactivated) (`HEPA`) | Dose 1 | 12 mo (365 d) | 12 mo (365 d) | none | none | |
| Hepatitis A (inactivated) (`HEPA`) | Dose 2 | 18 mo (548 d) | 18 mo (548 d) | none | 6 mo (183 d) | |
| Human papillomavirus (2-dose schedule, ages 9 to 14) (`HPV`) | Dose 1 | 9 yr (3287 d) | 9 yr (3287 d) | none | none | |
| Human papillomavirus (2-dose schedule, ages 9 to 14) (`HPV`) | Dose 2 | 9.42 yr (3439 d) | 9.5 yr (3470 d) | none | 5 mo (152 d) | |

Notes per vaccine (what the source says, what to check, what is not encoded):

- **BCG**: Source: minimum age at birth; single dose as early as possible, ideally within the first 2 months. Not encoded: PPD testing before late doses, HIV-related rules, dose volume by age.
- **Hepatitis B**: Source: birth dose within 24 hours (monovalent, newborns 2 kg or more); dose 2 at 1 to 2 months; dose 3 not before 24 weeks; minimum intervals 4 weeks (1 to 2), 8 weeks (2 to 3), 16 weeks (1 to 3). CHECK: dose 3 recommended age taken as 6 months from the '0, 1, 6 months' wording. Not encoded: the 16-week rule between doses 1 and 3, a 4th dose when the last dose was before 24 weeks, rules for babies of HBsAg-positive mothers and babies under 2 kg.
- **Diphtheria, tetanus, pertussis (DTwP or DTaP combinations)**: Source: minimum age 6 weeks; maximum age 7 years 0 days; primary 3 doses at least 4 weeks apart; boosters at 12 to 18 months and 4 to 6 years. CHECK: recommended ages of the primary doses are set to the earliest allowed ages (6, 10, 14 weeks) because the grid could not be read; the 6-month gap before booster 1 comes from the catch-up wording; the minimum gap before booster 2 was unclear in the text and is left blank. Not encoded: a 5th dose is not needed if the 4th was given at age 4 or older.
- **Tdap (or Td) for ages 7 to 18**: Source: minimum age 7 years; one Tdap at 7 to 18 years, then every 10 years. Not encoded: 10-yearly boosters, catch-up for unvaccinated children, pregnancy doses, school-based Td.
- **Polio (IPV)**: Source (IPV-only schedule): minimum age 6 weeks; 3 doses at least 4 weeks apart; first booster at 12 to 18 months, 6 months after dose 3; second booster at 4 to 6 years. CHECK: recommended ages of the primary doses are set to the earliest allowed ages. Not encoded: OPV doses, mixed OPV and IPV schedules, the rule that a 4th dose is not needed if dose 3 was given at age 4 or older.
- **Haemophilus influenzae type b**: Source: minimum age 6 weeks; primary 3 doses at 4-week intervals; booster at 12 to 15 months, 6 months after dose 3. CHECK: recommended ages of the primary doses are set to the earliest allowed ages. Not encoded: catch-up schedules that depend on age at first dose, no catch-up from age 5 unless high risk, high-risk schedules.
- **Pneumococcal conjugate**: Source: minimum age 6 weeks; primary 3 doses 4 to 8 weeks apart; 1 booster. Not encoded: the booster, because its age and maximum age depend on the product (PHiD-CV10, PCV10-SII, PCV13/15/20); catch-up by age; preterm and high-risk schedules; PPSV23.
- **Measles (monovalent, or MMR/MR if unavailable)**: Source: minimum age 9 months. Not encoded: outbreak dosing from 6 months, delays after IVIG or RIG.
- **Measles, mumps, rubella**: Source: minimum age 12 months; 2 doses; dose 2 usually at 4 to 6 years, may be earlier with a minimum of 4 weeks. Not encoded: MMRV, delays after IVIG or RIG.
- **Varicella**: Source: minimum age 12 months; 2 doses; dose 2 usually at 4 to 6 years, may be earlier at 3 months after dose 1; a dose given 4 weeks after dose 1 is valid. Not encoded: different intervals from age 13, MMRV.
- **Japanese encephalitis (live)**: Source: minimum age 9 months; ages 9 months to 17 years, 2 doses 12 months apart. CHECK: the source gives the spacing, not a minimum interval; 12 months is used for both. Not encoded: single dose over 17 years.
- **Hepatitis A (inactivated)**: Source: inactivated vaccine, minimum age 12 months, 2 doses at least 6 months apart. Not encoded: the live attenuated vaccine (minimum 18 months, single dose).
- **Human papillomavirus (2-dose schedule, ages 9 to 14)**: Source: minimum age 9 years; ages 9 to 14, 2 doses at 0 and 6 to 12 months; minimum interval 5 months. Not encoded: 3-dose schedule from age 15 and for immunocompromised patients, third dose when the gap was under 5 months, which products are for females only.

### DOH national program schedule

File: `reference-data/immunization/doh-epi/schedule-2026-draft1.json`. Days shown as overdue after the recommended date: **28 (placeholder, the pediatrician chooses)**.

| Vaccine (code) | Dose | Earliest age | Recommended age | Latest age | Shortest gap after previous dose | OK / change to |
|---|---|---|---|---|---|---|
| BCG (`BCG`) | Dose 1 | birth | birth | 12 mo (365 d) | none | |
| Hepatitis B (birth dose, then in pentavalent) (`HEPB`) | Birth dose | birth | birth | 2 wk (14 d) | none | |
| Hepatitis B (birth dose, then in pentavalent) (`HEPB`) | Dose 2 | 6 wk (42 d) | 6 wk (42 d) | 2 yr (730 d) | 4 wk (28 d) | |
| Hepatitis B (birth dose, then in pentavalent) (`HEPB`) | Dose 3 | 10 wk (70 d) | 10 wk (70 d) | 2 yr (730 d) | 4 wk (28 d) | |
| Hepatitis B (birth dose, then in pentavalent) (`HEPB`) | Dose 4 | 14 wk (98 d) | 14 wk (98 d) | 2 yr (730 d) | 4 wk (28 d) | |
| Diphtheria, tetanus, pertussis (in pentavalent) (`DTP`) | Dose 1 | 6 wk (42 d) | 6 wk (42 d) | 2 yr (730 d) | none | |
| Diphtheria, tetanus, pertussis (in pentavalent) (`DTP`) | Dose 2 | 10 wk (70 d) | 10 wk (70 d) | 2 yr (730 d) | 4 wk (28 d) | |
| Diphtheria, tetanus, pertussis (in pentavalent) (`DTP`) | Dose 3 | 14 wk (98 d) | 14 wk (98 d) | 2 yr (730 d) | 4 wk (28 d) | |
| Haemophilus influenzae type b (in pentavalent) (`HIB`) | Dose 1 | 6 wk (42 d) | 6 wk (42 d) | 2 yr (730 d) | none | |
| Haemophilus influenzae type b (in pentavalent) (`HIB`) | Dose 2 | 10 wk (70 d) | 10 wk (70 d) | 2 yr (730 d) | 4 wk (28 d) | |
| Haemophilus influenzae type b (in pentavalent) (`HIB`) | Dose 3 | 14 wk (98 d) | 14 wk (98 d) | 2 yr (730 d) | 4 wk (28 d) | |
| Oral polio vaccine (`OPV`) | Dose 1 | 6 wk (42 d) | 6 wk (42 d) | none | none | |
| Oral polio vaccine (`OPV`) | Dose 2 | 10 wk (70 d) | 10 wk (70 d) | none | 4 wk (28 d) | |
| Oral polio vaccine (`OPV`) | Dose 3 | 14 wk (98 d) | 14 wk (98 d) | none | 4 wk (28 d) | |
| Inactivated polio vaccine (`IPV`) | Dose 1 | 14 wk (98 d) | 14 wk (98 d) | none | none | |
| Inactivated polio vaccine (`IPV`) | Dose 2 | 9 mo (274 d) | 9 mo (274 d) | none | none | |
| Pneumococcal conjugate (`PCV`) | Dose 1 | 6 wk (42 d) | 6 wk (42 d) | none | none | |
| Pneumococcal conjugate (`PCV`) | Dose 2 | 10 wk (70 d) | 10 wk (70 d) | none | 4 wk (28 d) | |
| Pneumococcal conjugate (`PCV`) | Dose 3 | 14 wk (98 d) | 14 wk (98 d) | none | 4 wk (28 d) | |
| Measles, mumps, rubella (`MMR`) | Dose 1 | 9 mo (274 d) | 9 mo (274 d) | 2 yr (730 d) | none | |
| Measles, mumps, rubella (`MMR`) | Dose 2 | 12 mo (365 d) | 12 mo (365 d) | 2 yr (730 d) | 4 wk (28 d) | |

Notes per vaccine (what the source says, what to check, what is not encoded):

- **BCG**: Source: at birth; NIP catch-up to 1 year of age.
- **Hepatitis B (birth dose, then in pentavalent)**: Source: under NIP, birth dose plus 3 doses at 6, 10, 14 weeks; NIP catch-up birth dose up to 14 days old; catch-up pentavalent doses up to 2 years. CHECK: a missed birth dose is shown as past its maximum age and the later doses still count.
- **Diphtheria, tetanus, pertussis (in pentavalent)**: Source: pentavalent at 6, 10 and 14 weeks; catch-up pentavalent doses up to 2 years; minimum interval 4 weeks (from the PPS/PIDSP annotation).
- **Haemophilus influenzae type b (in pentavalent)**: Source: pentavalent at 6, 10 and 14 weeks; catch-up pentavalent doses up to 2 years; minimum interval 4 weeks (from the PPS/PIDSP annotation).
- **Oral polio vaccine**: Source: OPV at 6, 10 and 14 weeks. CHECK: 4-week minimum interval taken from the PPS/PIDSP polio annotation. Not encoded: campaign (SIA) doses do not count toward the primary series.
- **Inactivated polio vaccine**: Source: IPV dose 1 at 14 weeks, dose 2 at 9 months. CHECK: no minimum interval is given in the sources read.
- **Pneumococcal conjugate**: Source: NIP PCV at 6, 10, 14 weeks. CHECK: 4-week minimum interval taken from the PPS/PIDSP annotation (4 to 8 weeks apart).
- **Measles, mumps, rubella**: Source: NIP MMR at 9 and 12 months; NIP may give MMR to age 2 during catch-up; minimum 4 weeks between doses (PPS/PIDSP annotation). Not encoded: MR up to age 5 in catch-up, school-based MR.

## 3. Dosing rules

File: `reference-data/dosing/rules-2026-draft1.json`. The dose helper only shows its working beside the prescription; it never fills in the dose.

| Drug | Use | Route | mg/kg (min to max) | Per | Doses per day | Max mg per dose | Max mg per day | Youngest age | OK / change to |
|---|---|---|---|---|---|---|---|---|---|
| Paracetamol | Mild pain; fever | oral | 10 to 15 | dose | 4, 5, 6 | none in source | none in source | none | |
| Ibuprofen | Mild pain; fever | oral | 5 to 10 | dose | 3, 4 | none in source | none in source | 3 mo (92 d) | |

- **Paracetamol**: Source wording: 'paracetamol at 10-15 mg/kg every 4-6 h' (pain) and 'Paracetamol dose is 15 mg/kg every 6 h' (fever, children aged 2 months or more). CHECK: the source text read gives no maximum dose, so the helper applies no cap until the pediatrician adds one.
- **Ibuprofen**: Source wording: 'ibuprofen at 5-10 mg/kg every 6-8 h' for children over 3 months (pain) and 'Ibuprofen dose is 10 mg/kg every 6-8 h' (fever); 'like any NSAID, can cause gastritis'. CHECK: the source text read gives no maximum dose, so the helper applies no cap until the pediatrician adds one.

Only these two rules could be drafted, because the drug dosage annex of the WHO Pocket Book and the Philippine National Formulary manual could not be opened from the build environment. To add more, tell us which reference the clinic follows, or fill in this table for each drug:

| Drug | Use | Route | mg/kg (min to max) | Per dose or per day | Doses per day | Max mg per dose | Max mg per day | Youngest age | Source and page |
|---|---|---|---|---|---|---|---|---|---|
| | | | | | | | | | |

## 4. ICD-10 codes

Not included yet. WHO's download site could not be reached from the build environment, and WHO's terms for using ICD-10 inside commercial software should be confirmed first (permissions form: https://www.who.int/about/policies/publishing/permissions).

Once the official file is downloaded from https://icdcdn.who.int/icd10/index.html ("ICD-10 2019 version, plain text tabular"), one command builds the app's list from it: `node scripts/build-icd10.mjs <path to CODES.TXT> 2019`.

Please decide: is the WHO 2019 version the right one, or should the list follow the version PhilHealth uses for claims?

## 5. Still needed

| Item | Who |
|---|---|
| Marked-up copy of this sheet | Pediatrician |
| The DOH schedule checked against the current DOH issuance (the draft comes from secondary sources) | Pediatrician |
| The PPS/PIDSP recommended ages checked against the page 1 grid of the 2026 schedule | Pediatrician |
| Number of days after which a dose is called overdue (draft: 28) | Pediatrician |
| Maximum doses for paracetamol and ibuprofen, and the clinic's dosing reference | Pediatrician |
| `checks.csv` values from WHO's published tables | Developer, with internet access to who.int |
| ICD-10 file and licence confirmation | Owner |
| Confirmation of WHO's terms for showing its growth standards in commercial software (the tables come from WHO packages published under GPL-3) | Owner |
| Sign-off entries in `reference-data/SIGNOFF.json` (name, licence number, date) | Pediatrician |
