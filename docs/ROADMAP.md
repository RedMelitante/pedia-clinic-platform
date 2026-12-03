# Roadmap — Pedia Clinic Platform

Each milestone is sized for a few Claude Code sessions. Do them in order. Start each one in plan mode.
Definition of done for every item: tests written and passing, `pnpm lint && pnpm typecheck && pnpm test` green, RLS tests for new tables, box ticked here.

## Phase 1 — Clinic app MVP

### M0 — Project foundation
- [x] Next.js + TypeScript strict + Tailwind + shadcn/ui, pnpm
- [x] ESLint, Prettier, Vitest, Playwright set up; `pnpm` scripts from CLAUDE.md
- [x] Supabase CLI local setup; first migration; generated types
- [x] `.env.example`; README "how to run locally"
- [x] GitHub Actions CI: lint, typecheck, unit tests, DB tests
- [x] i18n strings file; base layout that works on tablet, desktop, phone

Notes from M0:
- End-to-end tests run on Chromium with tablet, desktop and phone viewports; real Safari/WebKit runs can be added before the pilot.
- The first migration holds shared helpers only; the first tables arrive in M1.
- Light theme only; the navigation shows later sections as "Coming soon".

### M1 — Auth, clinics, staff, audit
- [x] Sign up / sign in / sign out (Supabase Auth); MFA for owner and doctor
- [x] Create clinic; clinic switcher for users in several clinics
- [x] Invite staff with roles; accept invite
- [x] Doctor profile (PRC, PTR, S2, signature upload to private storage)
- [x] `is_clinic_member` / `has_clinic_role` SQL helpers + RLS pattern
- [x] `audit_log` table and server-side helper used by all later features
- [x] RLS tests: cross-clinic isolation, role restrictions

Notes from M1:
- Invites produce a one-time link that the owner sends themselves (Viber, SMS, email). Automatic invite emails wait for the email provider decision (D6).
- Two-step sign-in is enforced when an owner or doctor enters a clinic. Enforcing it inside the database as well is on the M9 security review list.
- The audit log has no viewer screen yet; owners can read it through the database. A viewer comes with M8 reports.

### M2 — Patients and guardians
- [x] Patient registration form + Zod schema
- [x] Guardians, linking, sibling detection by mobile number
- [x] Reminder consent capture (who recorded it, when)
- [x] Patient search (child, guardian, mobile)
- [x] Patient page: summary header (age, allergies, guardians, siblings)
- [x] Pediatric age display function + tests

Notes from M2:
- Corrected age for preterm babies is not shown yet; gestational age is stored. Waiting for the pediatrician's rules.
- Patients have no delete button. Soft-delete with a reason comes with the M9 onboarding/cleanup work.
- Age display thresholds and the typing-mistake limits on birth details need the pediatrician's review (D19, D20).

### M3 — Appointments and queue
- [x] Doctor calendar (day/week), visit types
- [x] Book siblings together
- [x] Walk-ins; today's queue board with statuses
- [x] Doctor "next patient" view

Notes from M3:
- The calendar is an agenda list per day and per week, not a drag-and-drop time grid. A grid can come with the redesign.
- Appointments can be cancelled but not rescheduled in place yet (cancel and book again).
- The Today page refreshes itself every 30 seconds; it does not use live push updates.
- No clinic hours or per-doctor schedules yet, so any time can be booked and overlaps are allowed (D26).

### M4 — Visits and vitals
- [x] Visit templates (well-child, sick, vaccine) + per-clinic editing
- [x] Visit note editor (tablet-friendly), vitals entry
- [x] ICD-10 search (from `reference-data/icd10/`) — built, but switched off until the list is added and signed off
- [x] Lock visit; addenda
- [x] Previous visits sidebar
- [x] Audit on view/create/update

Notes from M4:
- **ICD-10 list is missing.** `reference-data/icd10/` has only a README with the file format. Until a signed-off list is added, diagnoses are saved as the doctor's own text with no code.
- Built-in note headings are headings only (no checklists or clinical prompts). The pediatrician should review them (D30).
- Vitals limits only catch typing mistakes; they need the pediatrician's review (D31). No blood pressure field yet (not in the PRD list).
- The note saves when the doctor taps Save; there is no autosave yet.
- A wrong vitals entry is removed and entered again rather than edited.

### M5 — Growth charts
- [x] Loader for WHO LMS tables from `reference-data/growth/` — built; **the tables themselves are still missing** (blocked until data is added and signed off)
- [x] LMS z-score/percentile functions + tests — arithmetic tested with synthetic values; the test against WHO reference values runs automatically once a dataset and its `checks.csv` are added
- [x] Charts (weight-for-age, length/height-for-age, weight-for-length/height, BMI-for-age, head circumference) plotted from vitals
- [x] Print view for parents

Notes from M5:
- **No reference tables yet.** Charts plot the child's own measurements and say clearly that percentiles and z-scores are unavailable. Adding the WHO files and a sign-off entry turns on curves and scores with no code change (`reference-data/growth/README.md`).
- Not built, waiting for the pediatrician: corrected age for preterm babies, preterm charts, and any length/height adjustment (D38).
- Printing uses the browser's print dialog and is audited.

### M6 — Immunizations
- [x] Record doses (clinic, historical, given elsewhere)
- [x] Schedule definition JSON format + loader — built; **the schedules themselves are still missing** (blocked until schedules are added and signed off)
- [x] Forecaster function with extensive unit tests (on time, late, catch-up, missing history)
- [x] Due/overdue/upcoming panel on patient page
- [x] Printable vaccine record card

Notes from M6:
- **No DOH or PPS/PIDSP schedule yet.** Doses are recorded with the vaccine name as typed. The due/overdue panel says the schedules are not loaded. Adding a schedule file and a sign-off entry turns the forecast on (`reference-data/immunization/README.md`).
- Doses recorded before a schedule exists have no schedule code, so the forecast will not count them until a doctor re-enters or codes them. A coding tool for old entries should come with the first schedule.
- The forecaster handles minimum age, minimum interval, catch-up and maximum age. Product-specific, risk-group and seasonal rules are not supported yet (D44).
- The printable record is the browser print view of the record table, not a designed card or PDF. A PDF card comes with the M7 document work.
- Clinics cannot yet choose which schedule(s) to show; every signed-off schedule is shown.

### M7 — Prescriptions, certificates, documents
- [x] Prescription editor, favourites, dangerous-drug flag
- [x] Dose helper (only with signed-off rules) showing calculation steps — built; **the dosing rules themselves are still missing**, so the helper is switched off
- [x] Prescription PDF with doctor header and signature — as a print view (the browser saves it as PDF)
- [x] Certificate templates (med cert, fit-to-school, clearance) + PDF — as a print view
- [x] Attachments upload (private bucket, signed URLs)

Notes from M7:
- **No dosing rules and no drug list yet.** The doctor types every medicine and dose. Adding a signed-off rules file turns the dose helper on with no code change (`reference-data/dosing/README.md`).
- Prescriptions and certificates print through the browser (which can also save a PDF). No PDF library was added (D47).
- Medicines flagged as dangerous drugs are kept in the chart but never printed; the screen tells the doctor to use the official DOH form. The exact rules need the lawyer's and pediatrician's sign-off (D48).
- A doctor must have a PRC licence number in their profile before finalising a prescription or issuing a certificate.
- The built-in certificate wording is a plain starting point that needs the pediatrician's review (D50). Each clinic can replace it in Settings.
- A final prescription or an issued certificate cannot be edited. A prescription can be voided; a certificate can be taken off the chart and issued again.
- Attachments are PDF, PNG or JPEG up to 10 MB. There is no virus scanning yet; that goes on the M9 security review list.
- Only the signing doctor sees their signature image on screen; when someone else prints, the doctor signs by hand.

### M8 — Billing, reminders, reports
- [x] Price list, charges, payments (cash, GCash, Maya, card, HMO with LOA no.)
- [x] Daily sales summary
- [x] Messaging interface + Semaphore implementation
- [x] `send-reminders` job (appointment, vaccine due, vaccine overdue), consent check, message log — built; **not yet run against a live Supabase project or a real SMS account**
- [x] Basic reports

Notes from M8:
- **Nothing is sent yet.** The reminder job needs the owner's Semaphore account and the hosted Supabase project (M9). Steps are in `supabase/functions/send-reminders/README.md`. The job could not be run in the build environment, so it must be tested on staging first.
- **Vaccine reminders stay off** until a pediatrician signs off a schedule, even if a clinic switches them on (`supabase/functions/send-reminders/schedules.ts`).
- Reminder wording never names a vaccine or illness, because phones are often shared. The wording and the consent basis need the lawyer's review before the pilot (D58).
- Billing is an internal record, not a BIR invoice. Charges and payments cannot be edited or deleted, only voided with a reason.
- There is one running bill per child (all charges and payments), not a separate bill per visit. No discounts (senior/PWD do not apply to children, but sibling or staff discounts might be wanted) and no printed receipt yet.
- The "Billing" step on the queue board does not link straight to the bill yet; staff open it from the patient page.
- Reports count visits, patients seen, clinic doses and money for a chosen period, up to one year and 5,000 rows per list. CSV export is phase 2.
- The audit log viewer promised for M8 is not built; it moves to the M9 security work.

### M9 — Pilot readiness
- [x] Seed script with fake demo clinic (`pnpm db:seed`, local database only)
- [x] Onboarding flow for a new clinic (import patients from CSV)
- [ ] Privacy notice, terms, Data Processing Agreement pages (text from legal adviser) — drafts for the adviser are on the pages, marked "Draft, not yet in force" (D67); **the adviser's review is still missing**
- [x] Security review: RLS audit, dependency audit, headers, rate limits — see `docs/SECURITY_REVIEW.md`; ten open items listed there
- [ ] Staging → production deploy; backups verified — needs the owner's Supabase and Vercel accounts; checklist in `docs/DEPLOY.md`
- [ ] Pilot with advising pediatrician's clinic

Notes from M9:
- Two-step sign-in for owners and doctors is now enforced inside the database, not only in the app.
- Owners have an activity log screen (Settings, Activity log) showing who opened, changed or printed records.
- The import takes one CSV of children with one guardian each. It does not import visits, vaccines or balances. If any row is wrong, nothing is imported.
- Patients still have no delete button; soft-delete with a reason was planned for M9 and is not built.
- Rate limiting relies on Supabase Auth's built-in limits. App-level limits and CAPTCHA are deploy-time settings (security review item 5).
- **What stands between this build and a real pilot is listed in one place:** the "Still open" table in `docs/DECISIONS.md`, the open items in `docs/SECURITY_REVIEW.md`, and the pilot checklist in `docs/DEPLOY.md`.

## Phase 2 — Parents and growth
- [ ] Parent portal (magic link), released records only
- [ ] Online booking + website embed
- [ ] Vaccine inventory with lots and expiry alerts
- [ ] Viber reminders
- [ ] CSV exports, Filipino language
- [ ] Subscription billing for clinics (PayMongo)

## Phase 3 — Scale and compliance
- [ ] Offline mode
- [ ] Parent mobile app (Expo, Android + iOS)
- [ ] PhilHealth EMR service provider certification (YAKAP, eClaims)
- [ ] BIR electronic invoicing
- [ ] Telemedicine
- [ ] Multi-branch clinics
