# Product Requirements — Pedia Clinic Platform

Working name: **[Product Name]** (to be decided)
Owner: Digital Services Master
Market: private pediatric clinics in the Philippines (solo pediatricians first, then multi-doctor clinics)

## 1. Why this product
Clinic software in the Philippines today (SeriousMD, mWellMD, Medcurial, ClinicOS, ClinIQ, HashMicro) is general-purpose. None is built around how a pediatric clinic actually works:
- Two vaccine schedules side by side: the free **DOH EPI** schedule and the **PPS/PIDSP** recommended schedule with private vaccines.
- Growth tracking on **WHO** growth standards, with preterm charts for NICU graduates.
- One parent with several children; children with several guardians.
- Constant school and travel paperwork: fit-to-school certificates, clearances, vaccine records.

Pediatric-specific systems abroad (PCC, Office Practicum) prove the demand, but they are US-only and built around US insurance.

**Our wedge:** the easiest pediatric clinic system in the Philippines, centred on **vaccines, growth and parents**. Vaccine reminders bring families back to the clinic, which earns the clinic money and makes the software easy to justify.

Competitor price reference (Dec 2026): ₱1,499–₱1,950 per month. Our pricing is not decided.

## 2. Users
| User | Device | What they need |
|---|---|---|
| **Pediatrician** (often also the owner) | iPad / Android tablet, laptop | Fast charting, growth chart and vaccine status at a glance, quick prescriptions and certificates |
| **Secretary / front desk** | Desktop, phone | Booking, queue, patient registration, payments, sending reminders |
| **Clinic owner / admin** | Laptop | Staff accounts, clinic settings, prices, reports |
| **Parent / guardian** (phase 2) | Android phone (mostly) | Child's vaccine record, growth, upcoming visits, booking |

## 3. MVP scope (phase 1 — clinic app)
Each feature lists acceptance criteria Claude Code should test against.

### 3.1 Clinic accounts and staff
- Clinic owner signs up, creates a clinic (name, address, phone, logo, clinic hours).
- Owner invites staff by email with a role: `owner`, `doctor`, `secretary`.
- A user can belong to more than one clinic (doctors often hold clinics in several places) and switch between them.
- Doctor profile holds the details printed on prescriptions: full name, specialty, PRC license no., PTR no., S2 no. (optional), signature image.
- **Accept:** a secretary cannot see clinical notes editing controls; a user from another clinic cannot see any data.

### 3.2 Patients and guardians
- Register a child: name, sex, date of birth, birth weight/length, gestational age at birth, blood type (optional), allergies, notes.
- Link one or more guardians (name, relationship, mobile number, email, consent to SMS/Viber reminders).
- One guardian can be linked to several children (siblings); show siblings on the patient page.
- Search patients by child name, guardian name or mobile number.
- Age always shown in a pediatric format (e.g. "3 wk", "7 mo", "2 y 4 mo").
- Corrected age for preterm babies — **rules to be confirmed by the advising pediatrician**.
- **Accept:** registering a sibling reuses the existing guardian instead of creating a duplicate.

### 3.3 Appointments and queue
- Calendar of appointments per doctor; visit types: well-child, sick, vaccine-only, follow-up.
- Walk-ins added straight to today's queue.
- Queue board for the day: waiting → with doctor → done/billing → finished. Secretary moves patients along; doctor sees who is next.
- **Accept:** booking two kids of the same parent at the same time is one action.

### 3.4 Visits (charting)
- Visit note with templates per visit type (well-child, sick, vaccine). Templates editable per clinic.
- Vitals: weight, length/height, head circumference, temperature, heart rate, respiratory rate, O2 sat.
- Chief complaint, history, physical exam, assessment (ICD-10 search), plan.
- Previous visits listed on the side for quick reference.
- A finished visit is locked; later changes are addenda with author and time.
- **Accept:** every create/update writes to `audit_log`.

### 3.5 Growth charts
- Weight-for-age, length/height-for-age, weight-for-length/height, BMI-for-age, head circumference-for-age.
- WHO Child Growth Standards (0–5 years) and WHO Growth Reference (5–19 years), using LMS tables from `reference-data/`.
- Preterm chart option — **source to be confirmed by the advising pediatrician**.
- Plotted automatically from vitals; shows percentile and z-score per point.
- Printable for parents.
- **Accept:** percentile/z-score results match WHO reference values in unit tests.

### 3.6 Immunizations
- Record a dose: vaccine, product/brand, lot number, expiry, site, date given, given by, source (clinic stock / brought by parent / given elsewhere).
- Record past doses from the child's baby book (historical entries).
- **Forecast:** for each child, show doses that are due, overdue and upcoming, based on the selected schedule(s) (DOH EPI and/or PPS/PIDSP) stored as versioned data in `reference-data/`.
- Printable vaccine record card.
- **Accept:** the forecaster is a pure, heavily unit-tested function; schedule data is never hard-coded in components.

### 3.7 Prescriptions
- Write a prescription: generic name (required), brand (optional), strength, dosage form, dose, frequency, duration, quantity, instructions.
- Weight-based dose helper that shows the calculation for the doctor to accept or change — **dosing rules only from signed-off reference data**; the doctor always confirms the final dose.
- Printable/PDF prescription with the doctor's header (name, specialty, clinic, PRC, PTR, S2) and signature.
- Favourites / common prescriptions per doctor.
- Dangerous drugs: mark as needing the DOH special prescription form; do not generate an e-prescription for them.
- **Accept:** a prescription cannot be printed without the doctor's PRC number set.

### 3.8 Certificates and documents
- Templates: medical certificate, fit-to-school, clearance, vaccine record. Editable per clinic.
- Pre-filled from the chart; doctor reviews, then prints/PDFs.
- Upload attachments (lab results, referral letters) to private storage.

### 3.9 Billing (simple)
- Clinic price list (consult types, vaccines, procedures).
- Record charges per visit and payments (cash, GCash, Maya, card, HMO).
- HMO: record the HMO card and approval/LOA number per visit; clinic-editable HMO list.
- Daily sales summary.
- **Not in MVP:** issuing BIR invoices. The clinic keeps using its own BIR-registered invoices; our record is internal. See phase 3.

### 3.10 Reminders
- Automatic SMS reminders to consenting guardians: appointment tomorrow, vaccine due soon, vaccine overdue.
- Clinic can turn each reminder type on/off and edit the wording.
- Message log per patient.
- **Accept:** no message is sent to a guardian without recorded consent; every send is logged.

### 3.11 Reports (basic)
- Patients seen per day/week/month, visit types, vaccines given, revenue summary.

## 4. Phase 2 — parent portal and growth
- Parent web portal (magic-link login by mobile/email): children's vaccine record, growth charts, upcoming visits, documents released by the clinic.
- Online booking from the clinic's own page or website embed.
- Vaccine inventory: stock per product and lot, expiry alerts, auto-deduct when a dose is recorded.
- Viber/Messenger reminders in addition to SMS.
- Clinic reports export (CSV).
- Filipino language option.

## 5. Phase 3 — scale and compliance
- **Offline mode** for clinics with unstable internet.
- **Parent mobile app** (React Native/Expo) with push notifications.
- **PhilHealth**: software certification as an EMR service provider for YAKAP clinics and eClaims.
- **BIR**: electronic invoicing through an accredited provider or our own CAS/EIS certification.
- Telemedicine (video consults, e-prescriptions).
- Multi-branch clinics.

## 6. Out of scope (for now)
Hospital/inpatient features, lab information systems, pharmacy dispensing, insurance claim submission (until phase 3).

## 7. Success measures
- A secretary can register a new patient and queue them in under 1 minute.
- A doctor can finish a routine vaccine visit (vitals, dose, note, print record) in under 3 minutes.
- 5 pilot clinics using it daily for a month; at least one is the advising pediatrician's clinic.

## 8. Open decisions (owner to decide)
- Product name and domain
- Pricing and free trial length
- Hosting: Vercel or Cloudflare
- SMS provider (default proposal: Semaphore) and payment gateway for subscriptions (default proposal: PayMongo)
- Which advising pediatrician signs off clinical reference data
