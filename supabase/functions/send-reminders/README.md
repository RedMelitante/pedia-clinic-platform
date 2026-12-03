# send-reminders

Texts appointment and vaccine reminders to guardians who have given consent.
It is the only place the service-role key is used.

## What it needs (set as Supabase function secrets, never in the app)

| Name | What it is |
|---|---|
| `REMINDERS_JOB_SECRET` | A long random value. The schedule sends it as `Authorization: Bearer ...`. |
| `SEMAPHORE_API_KEY` | From the clinic platform's Semaphore account. Without it the job sends nothing. |
| `SEMAPHORE_SENDER_NAME` | Optional. A sender name approved by Semaphore. |

`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are provided by Supabase.

## Deploy and schedule

```
supabase functions deploy send-reminders --no-verify-jwt
supabase secrets set REMINDERS_JOB_SECRET=... SEMAPHORE_API_KEY=...
```

Then add an hourly schedule in the Supabase dashboard (Integrations, Cron)
that calls the function with the `Authorization` header above. The job
itself refuses to send outside 8:00 am to 6:59 pm Manila time.

## Status

- Appointment reminders: ready once the secrets are set and a clinic owner
  switches the reminder on in Settings.
- Vaccine reminders: **off** until a pediatrician signs off a schedule
  (see `schedules.ts`).
- This function has not been run against a live Supabase project yet. Test
  it on staging with a fake guardian and your own phone before the pilot.
