# Architecture — Pedia Clinic Platform

## 1. Overview
```
Browser (tablet / desktop / phone)
   │  Next.js App Router (server components + server actions)
   │  supabase-js with the user's session → RLS applies
   ▼
Supabase (Singapore)
   ├─ Postgres  (all data, RLS on every table)
   ├─ Auth      (email + password / magic link; MFA for owners & doctors)
   ├─ Storage   (private buckets: signatures, logos, attachments; signed URLs only)
   └─ Cron / Edge Functions (reminder sender, nightly jobs) ← only place using service-role key
         │
         └─ SMS provider API (Semaphore first, behind an interface)
```

## 2. Repository layout
```
/app                    Next.js routes
  /(auth)               sign in, sign up, invite acceptance
  /(clinic)/[clinicId]  everything inside a clinic
/components             UI (shadcn/ui based)
/lib
  /db                   typed Supabase clients, query helpers
  /clinical             pure functions: age, growth (LMS), immunization forecaster, dose helper
  /validation           Zod schemas
  /messaging            SMS provider interface + implementations
  /pdf                  prescription, certificate, vaccine card renderers
  /i18n                 strings
/reference-data         signed-off clinical data (see docs/CLINICAL_DATA.md)
/supabase
  /migrations           SQL migrations (schema + RLS policies)
  /tests                RLS / database tests
  /functions            edge functions (reminders)
/tests                  Vitest + Playwright
```

## 3. Multi-tenancy and roles
- Tenant = **clinic**. Every clinic-owned table has `clinic_id uuid not null`.
- `clinic_members (clinic_id, user_id, role)` where role ∈ `owner | doctor | secretary`. A member can hold more than one role (an owner who is also a doctor); see `docs/DECISIONS.md` D1 for the write-permission matrix.
- Helper SQL functions used by policies:
  - `is_clinic_member(clinic_id)` → true if `auth.uid()` belongs to that clinic
  - `has_clinic_role(clinic_id, roles text[])`
- Policy pattern per table:
  - SELECT: `is_clinic_member(clinic_id)`
  - INSERT/UPDATE: member with the right role (e.g. only `doctor` writes visit notes and prescriptions)
  - DELETE: no policy (soft-delete via `deleted_at` instead) for clinical tables
- Parents (phase 2) get a separate role path: `guardian_accounts` linked to `guardians`, with read-only policies limited to their own children and to records the clinic has released.

## 4. Data model (first version)
All tables: `id uuid primary key default gen_random_uuid()`, `created_at`, `updated_at`, `created_by`. Clinical tables also `deleted_at`.
Every clinic-owned table, including child tables such as `patient_guardians`, `visit_addenda`, `diagnoses` and `prescription_items`, also has `clinic_id uuid not null` even where it is not repeated in the lists below (see `docs/DECISIONS.md` D2). `doctor_profiles` is the one user-owned exception (D3).
IDs are UUIDs so the app can later create records offline.

**Clinic & people**
- `clinics` — name, address, phone, logo_path, timezone (default Asia/Manila), settings jsonb
- `clinic_members` — clinic_id, user_id, role, status (invited/active/removed)
- `doctor_profiles` — user_id, full_name, specialty, prc_no, ptr_no, s2_no, signature_path
- `patients` — clinic_id, first/middle/last name, sex, dob, birth_weight_g, birth_length_cm, gestational_age_weeks, gestational_age_days, blood_type, allergies (jsonb), notes
- `guardians` — clinic_id, name, relationship_default, mobile, email, reminder_consent (bool), consent_recorded_at, consent_recorded_by
- `patient_guardians` — patient_id, guardian_id, relationship, is_primary

**Scheduling**
- `appointments` — clinic_id, patient_id, doctor_id, starts_at, ends_at, visit_type, status, notes
- `queue_entries` — clinic_id, patient_id, appointment_id (nullable), date, position, status

**Clinical**
- `visits` — clinic_id, patient_id, doctor_id, appointment_id, visit_type, status (open/locked), started_at, locked_at, template_id, note jsonb (structured sections)
- `visit_addenda` — visit_id, author_id, text
- `vitals` — clinic_id, patient_id, visit_id, measured_at, weight_g, length_cm, height_cm, head_circ_cm, temp_c, heart_rate, resp_rate, o2_sat
- `diagnoses` — visit_id, icd10_code, description, is_primary
- `immunizations` — clinic_id, patient_id, visit_id (nullable for historical), vaccine_code, product_name, lot_no, expiry_date, dose_label, site, route, given_on, given_by, source (clinic_stock/brought/elsewhere), is_historical, verified_at, verified_by (historical doses encoded by a secretary stay unverified until a doctor confirms — D1)
- `prescriptions` — clinic_id, patient_id, visit_id, doctor_id, weight_used_g, status, printed_at
- `prescription_items` — prescription_id, generic_name, brand_name, strength, form, dose, frequency, duration, quantity, instructions, dose_calc jsonb (inputs + result shown to doctor), is_dangerous_drug
- `documents` — clinic_id, patient_id, visit_id, type (med_cert/fit_to_school/clearance/vaccine_record/attachment), template_id, content jsonb, file_path
- `templates` — clinic_id (null = system default), kind (visit_note/certificate), name, body jsonb

**Billing**
- `price_items` — clinic_id, name, category, price_centavos, active
- `charges` — clinic_id, visit_id, price_item_id, description, amount_centavos
- `payments` — clinic_id, visit_id, method (cash/gcash/maya/card/hmo), amount_centavos, reference, hmo_name, hmo_loa_no

**Messaging**
- `reminder_rules` — clinic_id, kind (appointment/vaccine_due/vaccine_overdue), enabled, days_offset, template_text
- `message_log` — clinic_id, guardian_id, patient_id, kind, channel (sms), to_number, body, provider_message_id, status, sent_at

**Security**
- `audit_log` — clinic_id, actor_id, action (create/update/delete/view/print/export), entity, entity_id, at, metadata jsonb (no patient-identifying text). Insert-only policy; no update/delete.

## 5. Clinical logic (in `/lib/clinical`, pure + unit-tested)
- **Age**: chronological age and pediatric display format; corrected age once rules are confirmed.
- **Growth**: z-score and percentile from WHO LMS parameters (L, M, S) for the child's sex and age (or length/height), using the standard LMS formula, with WHO's adjustment for extreme z-scores as described in WHO's documentation. Reference tables loaded from `reference-data/growth/`.
- **Immunization forecaster**: `forecast(patient, immunizationHistory, scheduleDefinitions, today) → { due[], overdue[], upcoming[], complete[] }`. Schedules are versioned JSON in `reference-data/immunization/`. No schedule logic in UI components.
- **Dose helper**: `suggestDose(drugRule, weightKg) → { suggestedDose, calculationSteps, warnings }`. Only uses signed-off rules; returns nothing if no rule exists. The doctor always confirms.

## 6. Security and privacy
- RLS on every table; tests for cross-clinic isolation (see CLAUDE.md rule 1).
- MFA required for `owner` and `doctor` roles (Supabase Auth TOTP).
- Session timeout on shared clinic devices (configurable, default 30 min idle) with a quick PIN/re-login.
- Storage buckets private; files served through short-lived signed URLs.
- Opening a patient chart, printing and exporting are audited.
- Backups: Supabase point-in-time recovery on the paid plan; monthly restore test.
- Data Privacy Act roles: the **clinic is the Personal Information Controller**; we are the **Personal Information Processor**. We need a Data Processing Agreement template for clinics, a privacy notice for patients/guardians, and our own DPO and NPC registration. (Legal review required.)
- Breach response: documented procedure; NPC notification rules to be confirmed by legal adviser.

## 7. Background jobs (the only places allowed to use the service-role key)
- `send-reminders` — runs hourly in clinic local time windows (e.g. 8am–7pm only); builds the list of due reminders, sends via the messaging interface, writes `message_log`.
- `nightly-maintenance` — expiry alerts (phase 2), cleanup of expired invites.

## 8. Integrations
- **SMS**: interface `MessagingProvider.send({to, body}) → {id, status}`; first implementation Semaphore (PH). Viber later.
- **PDF**: server-side rendering of prescriptions, certificates and vaccine cards (e.g. `@react-pdf/renderer`).
- **Payments (our subscriptions)**: PayMongo — phase 2.
- **Later**: PhilHealth (YAKAP EMR certification, eClaims), BIR e-invoicing, Philippine Health Information Exchange standards.

## 9. Offline (phase 3) — design choices made now so it is possible later
- UUID primary keys generated client-side are allowed.
- `updated_at` on every row for sync conflict detection.
- Server actions written to be idempotent (safe to retry).
- Keep clinical logic in pure functions in `/lib/clinical` so it can run on the client too.

## 10. Environments
- `local` (Supabase CLI), `staging`, `production` — separate Supabase projects.
- Secrets in environment variables only; `.env.example` lists names, never values.
- Seed data for local/staging uses **fake** patients only.
