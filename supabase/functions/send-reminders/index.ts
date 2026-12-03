// send-reminders: the background job that texts appointment and vaccine
// reminders (docs/ARCHITECTURE.md §7). Runs on Supabase Edge Functions (Deno),
// called once an hour by a schedule.
//
// This is the only code in the repository that uses the service-role key
// (CLAUDE.md rule 2). It never logs names, numbers or message text
// (CLAUDE.md rule 5): only counts and machine codes.
//
// Safety rules, in order:
//   1. The caller must present the job secret.
//   2. Nothing is sent outside 8:00 am to 6:59 pm Manila time.
//   3. Nothing is sent unless an SMS provider key is configured.
//   4. The database only returns guardians with recorded consent and a mobile
//      number, for reminders the clinic owner has switched on.
//   5. Each message is written to message_log before it is sent, and the
//      unique key there stops the same reminder going out twice.
import { createClient } from "npm:@supabase/supabase-js@2";

import { forecast } from "../../../lib/clinical/immunization.ts";
import { createSemaphoreProvider } from "../../../lib/messaging/semaphore.ts";
import {
  isWithinSendWindow,
  manilaDate,
  planAppointmentMessages,
  planVaccineMessages,
  type PlannedMessage,
} from "../../../lib/reminders/plan.ts";
import { SIGNED_OFF_SCHEDULES } from "./schedules.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

Deno.serve(async (request) => {
  const secret = Deno.env.get("REMINDERS_JOB_SECRET");
  if (!secret || request.headers.get("Authorization") !== `Bearer ${secret}`)
    return json({ error: "unauthorized" }, 401);

  const now = new Date();
  if (!isWithinSendWindow(now)) return json({ skipped: "outside_hours" });

  const apiKey = Deno.env.get("SEMAPHORE_API_KEY");
  if (!apiKey) return json({ skipped: "no_sms_provider" });
  const provider = createSemaphoreProvider({
    apiKey,
    senderName: Deno.env.get("SEMAPHORE_SENDER_NAME") || undefined,
  });

  const db = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const today = manilaDate(now);

  const planned: PlannedMessage[] = [];
  const appointments = await db.rpc("reminder_appointment_candidates", {
    p_today: today,
  });
  if (appointments.error) return json({ error: "candidates_failed" }, 500);
  planned.push(...planAppointmentMessages(appointments.data ?? []));

  if (SIGNED_OFF_SCHEDULES.length > 0) {
    const vaccines = await db.rpc("reminder_vaccine_candidates");
    if (vaccines.error) return json({ error: "candidates_failed" }, 500);
    planned.push(
      ...planVaccineMessages(vaccines.data ?? [], SIGNED_OFF_SCHEDULES, today, forecast),
    );
  }

  const counts = { planned: planned.length, sent: 0, failed: 0, already_logged: 0 };
  for (const item of planned) {
    // Log first. A duplicate key means an earlier run already handled it.
    const logged = await db
      .from("message_log")
      .insert({
        clinic_id: item.clinicId,
        guardian_id: item.guardianId,
        patient_id: item.patientId,
        kind: item.kind,
        channel: "sms",
        to_number: item.to,
        body: item.body,
        provider: provider.name,
        dedupe_key: item.dedupeKey,
      })
      .select("id")
      .single();
    if (logged.error) {
      if (logged.error.code === "23505") counts.already_logged += 1;
      else counts.failed += 1;
      continue;
    }

    const result = await provider.send({ to: item.to, body: item.body });
    await db
      .from("message_log")
      .update(
        result.ok
          ? {
              status: "sent",
              provider_message_id: result.id,
              sent_at: new Date().toISOString(),
            }
          : { status: "failed", error_code: result.code },
      )
      .eq("id", logged.data.id);
    if (result.ok) counts.sent += 1;
    else counts.failed += 1;
  }

  return json(counts);
});
