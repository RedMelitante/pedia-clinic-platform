"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { recordAudit } from "@/lib/audit";
import { requireClinic } from "@/lib/auth";
import { log } from "@/lib/log";
import { can } from "@/lib/roles";
import { manilaDateTimeToUtc, manilaIsoDate } from "@/lib/time";
import {
  addToQueueSchema,
  appointmentStatusSchema,
  bookAppointmentSchema,
  callNextSchema,
  queueStatusSchema,
} from "@/lib/validation/appointment";
import { fieldErrors, type FormState } from "@/lib/validation/common";

const text = (formData: FormData, key: string) => String(formData.get(key) ?? "");

export async function bookAppointments(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = bookAppointmentSchema.safeParse({
    clinicId: formData.get("clinicId"),
    doctorId: text(formData, "doctorId"),
    patientIds: formData.getAll("patientIds").map(String),
    date: text(formData, "date"),
    time: text(formData, "time"),
    durationMinutes: text(formData, "durationMinutes"),
    visitType: formData.get("visitType") || undefined,
    notes: text(formData, "notes"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const input = parsed.data;
  if (input.date < manilaIsoDate(new Date()))
    return { fieldErrors: { date: "errors.dateInPast" } };

  const { supabase, member } = await requireClinic(input.clinicId);
  if (!can.manageSchedule(member.roles)) return { error: "errors.notAllowed" };

  // The SQL function writes the audit rows together with the appointments.
  const { error } = await supabase.rpc("book_appointments", {
    p_clinic_id: input.clinicId,
    p_doctor_id: input.doctorId,
    p_patient_ids: input.patientIds,
    p_starts_at: manilaDateTimeToUtc(input.date, input.time).toISOString(),
    p_duration_minutes: input.durationMinutes,
    p_visit_type: input.visitType,
    p_notes: input.notes,
  });
  if (error) {
    log.error("appointment.book_failed", error, {
      clinicId: input.clinicId,
      code: error.code,
    });
    return { error: "errors.generic" };
  }
  redirect(`/c/${input.clinicId}/appointments?date=${input.date}`);
}

export async function setAppointmentStatus(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = appointmentStatusSchema.safeParse({
    clinicId: formData.get("clinicId"),
    appointmentId: formData.get("appointmentId"),
    status: formData.get("status"),
  });
  if (!parsed.success) return { error: "errors.invalid" };
  const input = parsed.data;

  const { supabase, member } = await requireClinic(input.clinicId);
  if (!can.manageSchedule(member.roles)) return { error: "errors.notAllowed" };

  const { data, error } = await supabase
    .from("appointments")
    .update({ status: input.status })
    .eq("id", input.appointmentId)
    .eq("clinic_id", input.clinicId)
    .eq("status", "booked")
    .select("id")
    .maybeSingle();
  if (error || !data) {
    log.error("appointment.status_failed", error, {
      clinicId: input.clinicId,
      appointmentId: input.appointmentId,
      code: error?.code ?? "not_found",
    });
    return { error: "errors.generic" };
  }
  await recordAudit(supabase, {
    clinicId: input.clinicId,
    action: "update",
    entity: "appointments",
    entityId: input.appointmentId,
    metadata: { status: input.status },
  });
  revalidatePath(`/c/${input.clinicId}`, "layout");
  return {};
}

export async function addToQueue(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = addToQueueSchema.safeParse({
    clinicId: formData.get("clinicId"),
    patientId: formData.get("patientId"),
    visitType: formData.get("visitType") || undefined,
    doctorId: text(formData, "doctorId"),
    appointmentId: text(formData, "appointmentId"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const input = parsed.data;

  const { supabase, member } = await requireClinic(input.clinicId);
  if (!can.manageSchedule(member.roles)) return { error: "errors.notAllowed" };

  // The SQL function numbers the entry and writes its audit row.
  const { error } = await supabase.rpc("add_to_queue", {
    p_clinic_id: input.clinicId,
    p_patient_id: input.patientId,
    p_visit_type: input.visitType,
    p_doctor_id: input.doctorId,
    p_appointment_id: input.appointmentId,
  });
  if (error) {
    if (error.code === "23505") return { error: "errors.alreadyInQueue" };
    log.error("queue.add_failed", error, {
      clinicId: input.clinicId,
      patientId: input.patientId,
      code: error.code,
    });
    return { error: "errors.generic" };
  }
  revalidatePath(`/c/${input.clinicId}`, "layout");
  if (formData.get("stay") === "1") return {};
  redirect(`/c/${input.clinicId}`);
}

export async function setQueueStatus(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = queueStatusSchema.safeParse({
    clinicId: formData.get("clinicId"),
    entryId: formData.get("entryId"),
    status: formData.get("status"),
  });
  if (!parsed.success) return { error: "errors.invalid" };
  const input = parsed.data;

  const { supabase, member } = await requireClinic(input.clinicId);
  if (!can.manageSchedule(member.roles)) return { error: "errors.notAllowed" };

  const { data, error } = await supabase
    .from("queue_entries")
    .update({ status: input.status })
    .eq("id", input.entryId)
    .eq("clinic_id", input.clinicId)
    .select("id")
    .maybeSingle();
  if (error || !data) {
    if (error?.code === "23505") return { error: "errors.alreadyInQueue" };
    log.error("queue.status_failed", error, {
      clinicId: input.clinicId,
      entryId: input.entryId,
      code: error?.code ?? "not_found",
    });
    return { error: "errors.generic" };
  }
  await recordAudit(supabase, {
    clinicId: input.clinicId,
    action: "update",
    entity: "queue_entries",
    entityId: input.entryId,
    metadata: { status: input.status },
  });
  revalidatePath(`/c/${input.clinicId}`, "layout");
  return {};
}

/** The doctor takes the next waiting child (theirs or unassigned), in queue order. */
export async function callNextPatient(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = callNextSchema.safeParse({ clinicId: formData.get("clinicId") });
  if (!parsed.success) return { error: "errors.invalid" };
  const { clinicId } = parsed.data;

  const { supabase, user, member } = await requireClinic(clinicId);
  if (!can.seePatients(member.roles)) return { error: "errors.notAllowed" };

  const { data: next } = await supabase
    .from("queue_entries")
    .select("id")
    .eq("clinic_id", clinicId)
    .eq("queue_date", manilaIsoDate(new Date()))
    .eq("status", "waiting")
    .or(`doctor_id.eq.${user.id},doctor_id.is.null`)
    .order("position")
    .limit(1)
    .maybeSingle();
  if (!next) return { error: "errors.noOneWaiting" };

  const { data, error } = await supabase
    .from("queue_entries")
    .update({ status: "with_doctor", doctor_id: user.id })
    .eq("id", next.id)
    .eq("clinic_id", clinicId)
    .eq("status", "waiting")
    .select("id")
    .maybeSingle();
  if (error || !data) {
    log.error("queue.call_next_failed", error, {
      clinicId,
      entryId: next.id,
      code: error?.code ?? "taken",
    });
    return { error: "errors.generic" };
  }
  await recordAudit(supabase, {
    clinicId,
    action: "update",
    entity: "queue_entries",
    entityId: next.id,
    metadata: { status: "with_doctor" },
  });
  revalidatePath(`/c/${clinicId}`, "layout");
  return {};
}
