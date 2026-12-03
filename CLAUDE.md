# Pedia Clinic Platform — Instructions for Claude Code

## What we are building
A multi-tenant SaaS for **pediatric clinics in the Philippines**.
- **Clinic app** (this repo, phase 1): a tablet-first web app for pediatricians, secretaries and clinic owners.
- **Parent portal** (phase 2): mobile-friendly web pages for parents/guardians.
- **Parent mobile app** (phase 3): React Native (Expo), Android + iOS from one codebase, in a separate package later.

Before starting any task, read:
- `docs/PRD.md` — what the product does and why
- `docs/ARCHITECTURE.md` — stack, data model, security
- `docs/ROADMAP.md` — milestones and the current task
- `docs/CLINICAL_DATA.md` — rules for medical reference data
- `docs/DECISIONS.md` — decisions made on open questions, and what still needs sign-off
- `docs/SECURITY_REVIEW.md` and `docs/DEPLOY.md` — open security items and the go-live checklist

## Stack (do not change without asking)
- **Next.js** (latest stable, App Router) + **TypeScript** in strict mode
- **Tailwind CSS** + **shadcn/ui**
- **Supabase**: Postgres, Auth, Storage, Row Level Security (RLS). Project region: **Singapore**
- Database schema via **Supabase CLI SQL migrations** in `supabase/migrations/`; TypeScript types generated with `supabase gen types`
- **supabase-js** with the signed-in user's session for all app queries, so RLS always applies
- **Zod** for validating every form and server action input
- **Vitest** (unit), **Playwright** (end-to-end), **pgTAP** or SQL tests for RLS policies
- **pnpm** as package manager
- Hosting: **Vercel** by default (decision can change to Cloudflare later)

## Non-negotiable rules
1. **Patient data is sensitive personal information** under the Philippine Data Privacy Act of 2012 (RA 10173). Every table that holds clinic or patient data has a `clinic_id` column and an RLS policy limiting access to members of that clinic. Every new table ships with an RLS test proving a user from Clinic A cannot read or write Clinic B's rows.
2. **The Supabase service-role key is never used in browser code or normal request handlers.** It is allowed only in the background jobs listed in `docs/ARCHITECTURE.md` (e.g. the reminder sender).
3. **Audit everything clinical.** Creating, updating or deleting a clinical record, and opening a patient chart, writes a row to `audit_log` (append-only; no update/delete policy).
4. **Never invent clinical content.** Vaccine schedules, growth reference tables, dosing rules, drug lists and ICD codes come only from files in `reference-data/` that a pediatrician has signed off (see `docs/CLINICAL_DATA.md`). If the data you need is missing, create a clearly marked placeholder, add a TODO, and tell the user. Never fill clinical values from memory.
5. **No patient data in logs.** Never print names, birthdays, diagnoses or notes to the console, analytics or error tracking. Log IDs only.
6. **Medical records are never hard-deleted.** Use `deleted_at` soft-deletes and keep history.
7. **Time:** store timestamps in UTC; display in `Asia/Manila`. Dates of birth are `date` columns (no time).
8. **Money:** store as integer centavos, currency PHP.
9. **Tablet-first UI:** design for iPad and 10-inch Android tablets (portrait and landscape) first, then desktop, then phone. Touch targets at least 44px. Fast to use one-handed during a consult.
10. **Language:** English UI for now, but keep all user-facing strings in one i18n file so Filipino can be added later.

## How to work
- Start each roadmap item in **plan mode**: read the docs, propose a plan (files, migrations, tests), and wait for approval before writing code.
- Keep changes small: one feature per branch/commit.
- Before saying a task is done, run: `pnpm lint && pnpm typecheck && pnpm test` (and `pnpm test:e2e` when UI flows changed). All must pass.
- After finishing a task, tick it in `docs/ROADMAP.md` and note anything left undone.
- When a requirement is unclear — especially clinical, legal, tax or privacy — **ask instead of guessing**.
- Prefer boring, well-known libraries over clever ones. Ask before adding a new dependency.

## Commands
- `pnpm dev` — run the app locally
- `pnpm build` / `pnpm start` — production build and server
- `pnpm lint` (ESLint + Prettier check) / `pnpm format` / `pnpm typecheck` / `pnpm test` / `pnpm test:e2e`
- `pnpm db:start` / `pnpm db:stop` — local Supabase (`supabase start` / `supabase stop`)
- `pnpm db:migrate` — rebuild the local database from migrations (`supabase db reset`)
- `pnpm db:types` — regenerate `lib/db/types.ts`
- `pnpm db:test` — run RLS/database tests (`supabase test db`)
- `pnpm db:seed` — fill the local database with a fake demo clinic

## Conventions set in M0
- Logging only through `lib/log.ts` (IDs and machine codes; free text is redacted). `console.*` is a lint error.
- User-facing strings only in `lib/i18n/en.ts`, read with `t("section.key")`.
- Dates and times only through `lib/time.ts`.
- Supabase clients only from `lib/db/client.ts` (browser) and `lib/db/server.ts` (server).
- New tables must pass `supabase/tests/000_rls_guard.test.sql` and ship their own cross-clinic isolation test.
- Buttons, links and inputs are at least 44px; the Playwright tests enforce this (`expectTouchTargets`).

## Conventions set in M1
- Every page inside a clinic calls `requireClinic(clinicId)` from `lib/auth.ts`; every server action does too, then checks the role with `can.*` from `lib/roles.ts`. RLS enforces the same rules in the database.
- Server actions: parse input with a Zod schema from `lib/validation/`, return a `FormState`, and call `recordAudit()` from `lib/audit.ts` for every clinical or staff change.
- Forms use `components/action-form.tsx` and `components/field.tsx`.
- Multi-row operations go through SQL functions (`create_clinic`, `create_invite`, `accept_invite`) rather than several client calls.
- Database tests sign in as fake users with the `tests.login()` helper pattern in `supabase/tests/010_*.sql`.
- Local setup: `pnpm db:start` then `pnpm env:local` writes `.env.local`.

## Conventions set in M3
- Screens are split so a redesign only touches presentation: pages load data and pass plain props to components such as `components/queue-board.tsx` and `components/patient-picker.tsx`; shared reads live in `lib/queries.ts`.
- Clinic-day logic (today's queue, day and week ranges) uses the Manila helpers in `lib/time.ts` (`manilaIsoDate`, `manilaDayRangeUtc`, `manilaDateTimeToUtc`), never the server's local date.
- SQL functions that create rows (`book_appointments`, `add_to_queue`) write their own `audit_log` rows; status updates call `recordAudit()`.

## Conventions set in M4
- Clinical reference files are read only through `lib/clinical/reference.ts`, which refuses any dataset without an entry in `reference-data/SIGNOFF.json`. Tests use made-up fixture rows in a temp folder, never real clinical values.
- A locked visit is frozen in the database (`private.guard_visit_lock`, `private.visit_must_be_open`); new clinical child tables of `visits` should attach the `visit_must_be_open` trigger.
- Limits in Zod schemas and CHECK constraints for measurements only catch typing mistakes and are listed in `docs/DECISIONS.md` for sign-off.

## Conventions set in M6
- `ActionForm` keeps typed values after an error; pass `resetOnSuccess` on "add another" forms.
- Fields that say who verified or gave something are stamped by database triggers from `auth.uid()`, never trusted from the client.
- Printable pages use `print:hidden` on controls and `PrintButton` with `auditPrint` so every print is audited.

## Conventions set in M7
- Printed documents use `components/doctor-letterhead.tsx` (`DoctorLetterhead`, `SignatureBlock`) with `loadDoctorHeader()` from `lib/queries.ts`.
- Signing a document (final prescription, certificate) needs the doctor's PRC number; the database triggers enforce it and actions map the error to `errors.prcMissing`.
- Private files: store under `<clinic_id>/<patient_id>/...` in the `attachments` bucket and open them only through a route handler that calls `requireClinic`, audits, and redirects to a one-minute signed URL.

## Conventions set in M8
- Money: parse and format only with `lib/money.ts` (whole centavos, no floating point). Totals come from `summarize()` in `lib/billing.ts`.
- Charges and payments are insert-and-void only (`private.guard_money`); never add an edit path.
- Files under `lib/messaging/` and `lib/reminders/`, and `lib/clinical/immunization.ts`, are also loaded by the Edge Function: relative imports with a `.ts` ending only, no `@/` alias, no Node modules.
- The reminder job reads candidates only through `reminder_appointment_candidates` and `reminder_vaccine_candidates`, which enforce consent. Do not query guardians directly from the job.
- When a page shows the same form several times, give each `Field`, `SelectField` and `TextAreaField` its own `id`.

## Reference data drafts
- Files in `reference-data/` may be drafts awaiting the pediatrician (`docs/REFERENCE_DATA_REVIEW.md`). A draft is copied from a named source, says DRAFT in its `source`, and has no `SIGNOFF.json` entry. Never add a sign-off entry yourself, and never fill a gap in a draft from memory.

## Conventions set in M9
- Owners and doctors must have passed two-step sign-in for any RLS helper to count them as members. Database tests sign in with `'aal', 'aal2'` in the fake token; use `tests.login_password_only()` to prove a first-step session is locked out.
- Scripts under `scripts/` sign in as an ordinary user. They never use the service-role key and refuse non-local databases.
- Legal text lives in `lib/i18n/legal-en.ts`. The owner asked for drafts for the adviser to edit; a document stays `status: "draft"` (and its page shows the draft warning) until the adviser approves it. Never mark one final yourself, and leave liability, fees, retention and legal-basis blanks for the adviser.
