# Going live: staging, production, backups

Nothing in this file has been done yet. It needs the owner's accounts, so it
is written as a checklist. Do staging first and only then production.

**Do not enter real patient data until the legal pages are final and the
"Still open" table in `docs/DECISIONS.md` is cleared.**

## Accounts the owner needs
1. **Supabase** (database, sign-in, files). Two projects: `pedia-staging` and `pedia-production`, both in **Southeast Asia (Singapore)**. Production needs the paid plan (session timeouts, daily backups, point-in-time recovery).
2. **Vercel** (hosting), connected to the GitHub repository.
3. **Semaphore** (SMS) with a registered sender name. Only needed for reminders.
4. A domain name and an email-sending service for sign-in emails (D6).

## Steps for each environment
1. Create the Supabase project. Keep the database password in a password manager.
2. Apply the schema: `supabase link --project-ref <ref>` then `supabase db push`.
3. In Supabase Auth settings:
   - Site URL and redirect URLs = the app's address.
   - Email confirmations **on**. Minimum password length 10. Leaked-password protection on.
   - Sessions: inactivity timeout 30 minutes, time-box 12 hours.
   - Multi-factor: TOTP on.
   - Custom SMTP = the email service.
4. In Vercel, create the project from the repository and set two variables:
   `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (from the Supabase API settings). **Never add the service-role key to Vercel.**
5. Deploy. Sign up, create a test clinic, set up two-step sign-in, and walk through: register a fake child, queue, visit, vitals, prescription, bill.
6. Reminders (staging first): follow `supabase/functions/send-reminders/README.md`. Test with a fake guardian whose mobile number is your own phone.
7. Backups (production): turn on point-in-time recovery. Once a month, restore the latest backup into a scratch project and check that a known fake patient is there. Write down the date each time.

## Reference data
Growth tables, ICD-10, vaccine schedules and dosing rules are files in
`reference-data/`. They reach production only through a normal pull request
that also adds the pediatrician's entry to `reference-data/SIGNOFF.json`.

## Pilot checklist
- [ ] Legal drafts reviewed by the adviser and marked final (`lib/i18n/legal-en.ts`), with every [BLANK] filled
- [ ] Data Processing Agreement signed with the pilot clinic
- [ ] Pediatrician sign-offs for the datasets the pilot will use
- [ ] Security review open items 1, 2, 5, 8, 9 closed (`docs/SECURITY_REVIEW.md`)
- [ ] Staff trained with the fake demo clinic (`pnpm db:seed` locally, or a demo clinic on staging)
- [ ] Existing patient list imported (Settings, Import patients) and spot-checked
- [ ] A named person at the clinic to report problems to, and a way to reach us
