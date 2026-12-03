# Decisions log

Decisions made on the open questions in the starter pack. Newest first within each section.
Anything marked **NEEDS SIGN-OFF** is a working default only and must be confirmed by the named person before real patient data is handled.

## Approved by the owner (2026-12-03)

### D1 — Who may write clinical data

| Action | owner (non-doctor) | doctor | secretary |
|---|---|---|---|
| Record vitals | no | yes | yes |
| Record a dose given in the clinic | no | yes | no |
| Encode historical (baby book) doses | no | yes | yes, saved as **unverified** until a doctor confirms |
| Visit notes, diagnoses, prescriptions, certificates | no | yes | no |
| Read clinical records | yes | yes | yes (no editing controls for notes) |

- A non-doctor owner has no clinical write access.
- An owner who is also a doctor holds both roles. `clinic_members` therefore stores a set of roles per member (final column design in the M1 plan); `has_clinic_role(clinic_id, roles[])` checks for overlap.
- A `nurse` role may be added later (it would take over in-clinic dose recording under the doctor). Not in the MVP.
- `immunizations` gains `verified_at` and `verified_by` (null = unverified). Unverified historical doses are shown with a clear "unverified" mark. Whether the forecaster may count unverified doses is a clinical question: **NEEDS SIGN-OFF (pediatrician)**. Default until then: they are shown but flagged, and the forecast says it relies on unverified history.

## Decided by Claude on the owner's instruction (2026-12-03)

The owner asked for best-judgment decisions on the remaining gaps. Each can be reversed.

- **D2 — `clinic_id` on every clinic-owned table.** `patient_guardians`, `visit_addenda`, `diagnoses`, `prescription_items` (and every future child table) carry `clinic_id uuid not null`, so one RLS pattern and one isolation test cover all tables (CLAUDE.md rule 1). A database test in `supabase/tests/` fails if a table in `public` lacks RLS or `clinic_id`, unless it is on an explicit allow-list.
- **D3 — `doctor_profiles` visibility.** The profile belongs to the user, not a clinic. It is readable by members of any clinic the doctor is an active member of, and writable only by the doctor. It is on the allow-list in D2.
- **D4 — Same family at two clinics.** Patients and guardians are per clinic; the same child at two clinics is two separate records. Each clinic is its own Personal Information Controller, so records are not shared across clinics.
- **D5 — Error tracking and analytics.** None in M0–M8. Before the pilot (M9) we propose a tool configured to scrub personal data; until then, logging goes through `lib/log.ts` (IDs only) and `console.*` is a lint error elsewhere.
- **D6 — Auth emails.** Local development uses the mail catcher that ships with the Supabase CLI. A transactional email provider for staging/production is chosen before M9.
- **D7 — Shared devices.** M1 ships the idle timeout (default 30 minutes) with a normal re-login. The quick PIN unlock is deferred until after the pilot feedback.
- **D8 — Hosting, SMS, payments.** Keep the defaults in the docs: Vercel, Semaphore (behind the messaging interface), PayMongo (phase 2).
- **D9 — i18n.** A plain typed strings file (`lib/i18n/`) with a `t()` helper; no i18n library until Filipino is actually added.
- **D10 — CI.** In addition to the ROADMAP list (lint, typecheck, unit tests, DB tests), CI runs a production build and a Playwright smoke test.
- **D11 — Toolchain versions.** Use the versions the official scaffolding tools install; upgrade TypeScript majors only once Next.js supports them.
- **D12 — Working name.** `pedia-clinic-platform` / "Pedia Clinic" until the owner picks the product name and domain.

## Decided during M1 (2026-12-03)

- **D13 — Build order.** The owner approved building M1 to M9 straight through, one pull request per milestone, without a separate plan approval for each. Screens are built fully now; a visual redesign may follow, so UI components stay separate from data and logic.
- **D14 — Staff invites.** The owner creates an invite for an email address and gets a one-time link (valid 7 days) to send by any channel. Only the hash of the token is stored, and only the invited email can accept. Automatic invite emails come after D6.
- **D15 — Two-step sign-in.** Authenticator-app codes (TOTP). Required for owners and doctors each time they enter a clinic; optional for secretaries. Enforced in the app now; database-level enforcement is reviewed in M9.
- **D16 — Idle sign-out.** 30 minutes idle, 12 hours maximum, set in Supabase Auth session settings. On hosted Supabase this setting needs a paid plan, which production needs anyway for backups.
- **D17 — Audit log readers.** Any clinic member writes audit rows (as themselves only); only owners read them. Rows cannot be changed or deleted by anyone, including privileged database roles.
- **D18 — Signature images.** Stored in a private bucket under the doctor's own folder; only the doctor can read or replace them, through short-lived signed links.

## Decided during M2 (2026-12-03)

- **D19 — Age display.** Under 14 days: days ("5 d"). Under 3 months: completed weeks ("3 wk"). Under 2 years: completed months ("7 mo"). From 2 years: years and months ("2 y 4 mo"). A display convention only. **NEEDS SIGN-OFF (pediatrician)** on the thresholds.
- **D20 — Typing-mistake limits on birth details.** Birth weight 200–9000 g, birth length 20–70 cm, gestational age 20–45 weeks. These only reject obvious typos; they are not clinical ranges. **NEEDS SIGN-OFF (pediatrician)** that nothing legitimate is rejected.
- **D21 — Sibling detection.** One guardian record per mobile number per clinic. Registering a child with a mobile number already on file links the existing guardian, and the form says so before saving. Guardians without a mobile number are never merged automatically.
- **D22 — Mobile numbers.** Philippine mobile numbers only for now, stored as +639XXXXXXXXX. Landlines and foreign numbers are not accepted in the mobile field (SMS reminders need a PH mobile).
- **D23 — Registration rights.** Doctors and secretaries register and edit patients and guardians; a non-doctor owner can read but not write (extends D1).
- **D24 — Allergies.** Free text list as written by the clinic, shown in red on every patient header. A coded allergy list would need signed-off reference data.

## Decided during M3 (2026-12-03)

- **D25 — Who runs the schedule.** Any active clinic member (owner, doctor, secretary) can book, cancel, mark arrivals and move patients through the queue. Scheduling is front-desk work, not a clinical record. Only doctors see the "next patient" card.
- **D26 — Overlapping bookings are allowed.** Many Philippine pedia clinics run first-come-first-served within a clinic session and book siblings into one slot, so the app does not block two bookings at the same time. Queue numbers decide the order on the day.
- **D27 — Queue rules.** One queue per clinic per Manila calendar day, numbered from 1 in arrival order. A child can be in the active queue only once a day. Steps: waiting, with doctor, billing, finished. Finishing completes the linked appointment.
- **D28 — Visit types.** Well-child check, sick visit, vaccine only, follow-up. Default length 15 minutes (10 to 60 offered).
- **D29 — Booking notes are not clinical.** The notes box on a booking is for the front desk (for example "bring baby book") and says so on the form. Medical details belong in the visit note (M4).

## Decided during M4 (2026-12-03)

- **D30 — Visit note headings.** Built-in headings per visit type live in `lib/visit-templates.ts` and are headings only. A clinic's doctors can replace them in Settings. Headings are copied into each note when the visit starts, so later edits never change old notes. **NEEDS SIGN-OFF (pediatrician)** on the built-in headings.
- **D31 — Typing-mistake limits on vitals.** Weight 0.2–200 kg, length/height 20–220 cm, head circumference 15–70 cm, temperature 30–45 °C, heart rate 20–300, breathing rate 5–150, oxygen saturation 50–100. These only reject typos; nothing is flagged as normal or abnormal. **NEEDS SIGN-OFF (pediatrician)** that nothing legitimate is rejected.
- **D32 — Vitals before the visit.** A secretary can record vitals while the child waits. They attach to the visit when the doctor starts it (same Manila day), or straight away if a visit is already open.
- **D33 — One open visit per child.** Starting a visit when one is already open returns the open one.
- **D34 — Locking.** The doctor ticks "Finish and lock" when saving. A locked visit, its vitals and its diagnoses cannot change (enforced in the database). Later remarks are addenda, signed with author and time by the server, and cannot be edited or deleted.
- **D35 — Diagnoses without the ICD-10 list.** Free text typed by the doctor, code left empty. Once a signed-off list exists, a code is accepted only if it is in that list and the description is taken from the list.
- **D36 — Any doctor of the clinic** can write in an open visit, lock it, and add addenda (doctors cover for each other). Every action is audited with the user who did it.

## Decided during M5 (2026-12-03)

- **D37 — Growth without reference tables.** Until WHO tables are added and signed off, charts show the child's measurements only, with a notice. No placeholder LMS numbers exist anywhere in the repository; tests use synthetic values that are labelled as such.
- **D38 — Calculation method.** Standard LMS formula with the WHO adjustment beyond ±3 (ARCHITECTURE §5). Between table rows the app uses a straight line; outside a table it gives no result. Age is counted in days on the Manila calendar; monthly tables use 30.4375 days per month. No length/height adjustment and no corrected age yet. **NEEDS SIGN-OFF (pediatrician)** on interpolation, the length/height rule and corrected age.
- **D39 — Reference lines shown.** z-scores −3, −2, 0, +2, +3, in grey, labelled. The app does not label any result as normal or abnormal.
- **D40 — Weight-for-length or -height.** The chart uses length if the latest measurement has a length, otherwise height.

## Decided during M6 (2026-12-03)

- **D41 — Verification is set by the server.** A doctor's own entry is verified by that doctor. A secretary's baby-book entry is unverified until a doctor taps "Confirm dose". The client cannot set these fields (database trigger).
- **D42 — Clinic doses are recorded on the day.** A dose given in the clinic must be dated today (Manila) and joins the child's open visit, so it locks with the visit. Anything earlier is a past dose ("from records").
- **D43 — Vaccine names without a schedule.** Until a schedule is signed off, staff type the vaccine name as written on the vial or baby book. Once schedules exist, the vaccine is picked from the schedule and its code is stored; a code is accepted only if it is in a signed-off schedule.
- **D44 — Forecast rules.** Defined in `reference-data/immunization/README.md`: date-order matching, minimum age, minimum interval, catch-up by minimum interval, maximum age, and an `overdueGraceDays` value chosen by the pediatrician in the schedule file. Early doses do not count and are flagged; there is no grace period for early doses. **NEEDS SIGN-OFF (pediatrician)** on these rules and on how to express product-specific and risk-group rules.
- **D45 — Unverified doses in the forecast.** Counted, with a clear notice that the forecast relies on unconfirmed history (the default from D1). **NEEDS SIGN-OFF (pediatrician).**
- **D46 — Forms keep what was typed.** After a validation error every form keeps its values. "Add another" forms clear after a successful save.

## Decided during M7 (2026-12-03)

- **D47 — Print views instead of a PDF library.** Prescriptions and certificates are designed print pages; the browser prints them or saves them as PDF. This avoids a new dependency and keeps one layout for screen and paper. Every print is audited and the first print time is stored.
- **D48 — Dangerous drugs.** The doctor ticks "dangerous drug" on a medicine. Such items stay in the chart but are never printed on the ordinary prescription; the screen says to write them on the official DOH special prescription form. The S2 number is stored in the doctor profile. There is no built-in list of dangerous drugs. **NEEDS SIGN-OFF (lawyer / pediatrician)** on this handling.
- **D49 — Prescription life cycle.** Draft, final, void. Only the doctor who wrote it can change a draft, finalise it or void it. Finalising needs the doctor's PRC number and at least one medicine, and freezes the prescription (enforced in the database). The weight shown is the latest recorded weight when the prescription was started.
- **D50 — Certificate wording.** Built-in starting texts live in `lib/certificates.ts` and contain no clinical judgement beyond what the doctor types. Clinics can replace them in Settings; placeholders are filled from the chart, and the diagnosis placeholder uses the doctor's own diagnosis text from the latest visit. The doctor reviews the text before issuing; an issued certificate cannot be edited. **NEEDS SIGN-OFF (pediatrician)** on the built-in wording.
- **D51 — Favourites are personal.** Each doctor keeps their own favourite medicines per clinic, typed by them. Nothing is pre-filled.
- **D52 — Dose helper.** Works only from signed-off rules in `reference-data/dosing/`. It shows the rule, the weight, the multiplication and any maximum applied, and never fills the dose field by itself. It refuses when the weight is missing, the child is below the rule's minimum age, or the number of doses a day is not in the rule. **NEEDS SIGN-OFF (pediatrician)** on the rule format.
- **D53 — Attachments.** Doctors and secretaries upload PDF, PNG or JPEG files up to 10 MB into a private bucket, in a folder per clinic and patient. Files open through a link that lasts one minute, after a membership check, and each opening is audited. Only doctors take a document off the chart; the file is kept (soft delete).

## Decided during M8 (2026-12-03)

- **D54 — Who handles money.** Any active member (owner, doctor, secretary) records charges and payments, because in small clinics the doctor often collects. Only the owner edits the price list and reminder settings; the owner and secretaries keep the HMO list. Activity and revenue reports are for owners and doctors; the daily sales summary is open to all staff for end-of-day closing.
- **D55 — Money records are never edited.** A charge or payment can only be voided with a reason (who and when are stamped by the database). Prices and HMO names are copied onto each entry, so later changes to the lists never alter old bills. Amounts are whole centavos.
- **D56 — One running bill per child.** Charges and payments belong to the child and a clinic day; they also link to the open visit when there is one. Balance = charges minus payments. An HMO payment must name an HMO from the clinic's list and carry the LOA number.
- **D57 — Reminders are off by default and consent is checked in the database.** A clinic owner switches each reminder on. The job can only read guardians who have recorded consent and a mobile number, through two database functions that staff cannot call. Messages go out between 8:00 am and 6:59 pm Manila time, at most once per event and guardian, and each one is logged before it is sent.
- **D58 — Reminder wording.** Built-in texts in `lib/reminders/plan.ts` use the child's first name, the clinic name and phone, and the appointment date and time. They never name a vaccine or illness. No opt-out keyword is offered yet because replies are not processed; a guardian opts out by telling the clinic, which switches consent off. **NEEDS SIGN-OFF (lawyer / privacy adviser)** on the wording and the consent basis.
- **D59 — Vaccine reminder timing.** "Due soon": a dose is recommended within the next N days (default 7). "Overdue": the forecaster marks a dose overdue and N days (default 7) have passed since its recommended date. One message per child, guardian and due date, however many vaccines fall on that date. **NEEDS SIGN-OFF (pediatrician)** together with the schedules.
- **D60 — SMS provider.** Semaphore behind `MessagingProvider` (`lib/messaging/`). The API key lives only in the reminder job's secrets. The job is a Supabase Edge Function and is the only code that uses the service-role key.

## Decided during M9 (2026-12-03)

- **D61 — Two-step sign-in in the database.** `is_clinic_member` and `has_clinic_role` treat an owner or doctor without a completed second step as a non-member, so every table and file policy enforces it. Before the second step a user sees only the names of their own clinics. This closes the item left open in D15. Whether secretaries must also use two-step sign-in is the owner's call (security review item 3).
- **D62 — Patient import.** One CSV file, up to 500 children, columns listed on the import screen. All rows are checked first; one mistake means nothing is imported. A child already on file (same first name, last name and date of birth) is skipped, so a file can be imported twice safely. Guardians are matched by mobile number as in D21. Reminder consent is never imported.
- **D63 — Legal pages are placeholders.** `/legal/privacy`, `/legal/terms` and `/legal/dpa` exist and say plainly that the text is not written. No legal wording was drafted by Claude. **NEEDS SIGN-OFF (lawyer / privacy adviser)** before any real patient data.
- **D64 — Demo data.** `pnpm db:seed` creates a fake clinic through the same functions the app uses, never with the service-role key, and refuses to run against anything but a local database.
- **D65 — Browser security headers.** HSTS, a Permissions-Policy that turns off camera, microphone and location, and a Content-Security-Policy limited to the app and its Supabase project. Inline scripts are still allowed because Next.js needs them without nonces; tightening this is security review item 4.
- **D66 — Draft reference data ahead of the pediatrician (owner's request, 2026-12-03).** WHO growth tables, two vaccine schedules and two dosing rules are now in `reference-data/` as drafts copied from named sources, with a review sheet (`docs/REFERENCE_DATA_REVIEW.md`) for the pediatrician to mark up. None has a sign-off entry, so the app still ignores them. ICD-10 is not included: the WHO file could not be downloaded here and its licence for commercial software needs confirming.
- **D67 — Draft legal texts ahead of the lawyer (owner's request, 2026-12-03).** This replaces D63. The privacy notice, terms of use and Data Processing Agreement are drafted in `lib/i18n/legal-en.ts` for the adviser to edit. Each page shows a "Draft, not yet in force" warning until its document is marked final with the adviser's name and an effective date. Liability, warranty, indemnity, fees, retention periods and the legal basis for processing are left as blanks in square brackets on purpose. **NEEDS SIGN-OFF (lawyer / privacy adviser)** before any real patient data.

## Still open — needs a specific person

| Item | Who | Needed by |
|---|---|---|
| Product name, domain, pricing, trial length | Owner | M9 |
| Advising pediatrician who signs off reference data | Owner | M5 |
| Corrected-age rules for preterm babies | Pediatrician — **NEEDS SIGN-OFF** | M2 (display), M5 |
| Preterm growth chart source and licence | Pediatrician — **NEEDS SIGN-OFF** | M5 |
| All datasets in `docs/CLINICAL_DATA.md` | Pediatrician — **NEEDS SIGN-OFF** | M4–M7 |
| Whether unverified historical doses count in the forecast | Pediatrician — **NEEDS SIGN-OFF** | M6 |
| Consent to process a minor's health record (beyond SMS consent), privacy notice, Data Processing Agreement, NPC registration, breach notification rules | Lawyer / privacy adviser — **NEEDS SIGN-OFF** | M9, before any real patient data |
| Dangerous-drug prescription handling and S2 rules | Lawyer / pediatrician — **NEEDS SIGN-OFF** | M7 |
| Semaphore account, sender name and API key for reminders | Owner | M9 |
| Supabase (Singapore, paid plan) and Vercel accounts, domain, email service | Owner | M9 deploy |
| Whether secretaries must use two-step sign-in; whether public sign-up stays open | Owner | Before pilot |
| Independent security review | Owner to arrange | Before pilot |
| Reminder wording and consent basis for SMS | Lawyer / privacy adviser — **NEEDS SIGN-OFF** | M9 |
