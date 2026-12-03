# Security review (M9)

Date: 2026-12-03. Reviewer: Claude, as part of milestone M9. This is a
developer's self-review, **not** an independent security assessment. Before
real patient data is used, a person with security experience should read it
and the open items at the end.

## What was checked

### 1. Row Level Security
- Every table in `public` has RLS on, a `clinic_id` column (two documented exceptions: `clinics`, `doctor_profiles`), and at least one policy. `supabase/tests/000_rls_guard.test.sql` fails the build otherwise.
- Every milestone ships a test that a Clinic B user cannot read or write Clinic A rows. 255 database tests pass.
- The `anon` role has no table privileges. `authenticated` gets only select/insert/update where policies exist; there is no delete privilege on patient tables.
- Security-definer functions set an empty `search_path` and are granted only to the roles that need them. The two reminder functions are callable only by `service_role`.
- Storage: `signatures` (own folder only) and `attachments` (clinic folder, members only) are private; files are reached through signed links that last 60 to 120 seconds.

### 2. Two-step sign-in, now enforced in the database
- **Changed in M9.** `is_clinic_member` and `has_clinic_role` now return false for an owner or doctor whose session has not passed the second step. Before, only the app checked this, so a stolen password alone could have read data straight from the API.
- A user at the first step can still see the names of their own clinics (needed to reach the two-step page) and their own membership row, nothing else.
- Secretaries are not required to use two-step sign-in (D15). See open item 3.

### 3. Service-role key
- Not present in the app, `.env.example`, or CI. ESLint blocks any `SERVICE_ROLE` property access in app code. It is read only in `supabase/functions/send-reminders/index.ts`.

### 4. Logging
- `console.*` is a lint error; `lib/log.ts` accepts IDs and machine codes and redacts free text. The reminder job returns counts only. Import errors are shown to the user and never logged.

### 5. Audit trail
- `audit_log` is append-only for every role (triggers block update, delete and truncate). Chart opens, clinical writes, prints, file opens, billing entries and imports are recorded. **Added in M9:** an activity log screen for owners.

### 6. Input handling
- Every server action parses input with Zod and re-checks clinic membership and role on the server. Names and prices used in bills come from the database, not the browser.
- Uploads: type allow-list (PDF, PNG, JPEG), 10 MB limit, server-generated storage path with a sanitised file name. CSV import: 1 MB and 500 rows, all-or-nothing.
- No raw SQL is built from user input; no `dangerouslySetInnerHTML`.

### 7. HTTP headers
- Already present: `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Cache-Control: no-store`.
- **Added in M9:** `Strict-Transport-Security`, `Permissions-Policy`, and a `Content-Security-Policy` that limits connections to the app and its Supabase project and forbids framing. Scripts still allow `'unsafe-inline'` (see open item 4).

### 8. Dependencies
- `pnpm audit --prod` reported no known vulnerabilities on 2026-12-03. No dependency was added in M1 to M9 beyond the M0 scaffold.

### 9. Sessions and passwords
- Minimum password length 10. Sessions end after 30 minutes idle and 12 hours at most (needs a paid Supabase plan in production).
- Sign-in, sign-up and code-verification rate limits are Supabase Auth's built-in limits. The app adds none of its own (open item 5).

## Open items before real patient data

| # | Item | Who |
|---|---|---|
| 1 | Independent review of the RLS policies and this document | Owner to arrange |
| 2 | Hosted Supabase settings: confirm email sign-up confirmation is ON, leaked-password protection ON, session timeouts applied, point-in-time recovery ON, region Singapore | Owner + Claude at deploy |
| 3 | Decide whether secretaries must also use two-step sign-in (they can read all clinical records) | Owner |
| 4 | Move the Content-Security-Policy to nonces so `'unsafe-inline'` can be dropped | Claude, after the pilot starts |
| 5 | Rate limits in front of the app (Vercel firewall rules or similar) and CAPTCHA on sign-up | Owner + Claude at deploy |
| 6 | Virus scanning of uploaded files | Decide after pilot feedback |
| 7 | Error tracking with personal data scrubbed (D5) | Owner to pick a tool |
| 8 | Run `send-reminders` on staging with a fake guardian before switching any clinic on | Owner + Claude |
| 9 | Restore test from a backup, and a written breach-response procedure | Owner + legal adviser |
| 10 | Anyone can sign up and create a clinic. For the pilot, consider turning public sign-up off and inviting clinics | Owner |
