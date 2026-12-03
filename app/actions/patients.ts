"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { recordAudit } from "@/lib/audit";
import { requireClinic } from "@/lib/auth";
import { log } from "@/lib/log";
import { manilaIsoDate } from "@/lib/time";
import { fieldErrors, type FormState } from "@/lib/validation/common";
import {
  addGuardianSchema,
  lookupGuardianSchema,
  registerPatientSchema,
  updateConsentSchema,
  updatePatientSchema,
} from "@/lib/validation/patient";

const canRegister = (roles: readonly string[]) =>
  roles.includes("doctor") || roles.includes("secretary");

const text = (formData: FormData, key: string) => String(formData.get(key) ?? "");

function patientInput(formData: FormData) {
  return {
    firstName: text(formData, "firstName"),
    middleName: text(formData, "middleName"),
    lastName: text(formData, "lastName"),
    sex: formData.get("sex") || undefined,
    dob: text(formData, "dob"),
    birthWeightG: text(formData, "birthWeightG"),
    birthLengthCm: text(formData, "birthLengthCm"),
    gestationalAgeWeeks: text(formData, "gestationalAgeWeeks"),
    gestationalAgeDays: text(formData, "gestationalAgeDays"),
    bloodType: text(formData, "bloodType"),
    allergies: text(formData, "allergies"),
    notes: text(formData, "notes"),
  };
}

function guardianInput(formData: FormData) {
  return {
    guardianName: text(formData, "guardianName"),
    guardianRelationship: text(formData, "guardianRelationship"),
    guardianMobile: text(formData, "guardianMobile"),
    guardianEmail: text(formData, "guardianEmail"),
    reminderConsent: formData.get("reminderConsent") === "on",
  };
}

export async function registerPatient(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = registerPatientSchema.safeParse({
    clinicId: formData.get("clinicId"),
    ...patientInput(formData),
    ...guardianInput(formData),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const input = parsed.data;
  if (input.dob > manilaIsoDate(new Date()))
    return { fieldErrors: { dob: "errors.dateInFuture" } };

  const { supabase, member } = await requireClinic(input.clinicId);
  if (!canRegister(member.roles)) return { error: "errors.notAllowed" };

  const { data: patientId, error } = await supabase.rpc("register_patient", {
    p_clinic_id: input.clinicId,
    p_first_name: input.firstName,
    p_middle_name: input.middleName,
    p_last_name: input.lastName,
    p_sex: input.sex,
    p_dob: input.dob,
    p_birth_weight_g: input.birthWeightG,
    p_birth_length_cm: input.birthLengthCm,
    p_gestational_age_weeks: input.gestationalAgeWeeks,
    p_gestational_age_days: input.gestationalAgeDays,
    p_blood_type: input.bloodType,
    p_allergies: input.allergies,
    p_notes: input.notes,
    p_guardian_name: input.guardianName,
    p_guardian_relationship: input.guardianRelationship,
    p_guardian_mobile: input.guardianMobile,
    p_guardian_email: input.guardianEmail,
    p_reminder_consent: input.reminderConsent,
  });
  if (error || !patientId) {
    log.error("patient.register_failed", error, {
      clinicId: input.clinicId,
      code: error?.code ?? "unknown",
    });
    return { error: "errors.generic" };
  }
  redirect(`/c/${input.clinicId}/patients/${patientId}`);
}

export async function updatePatient(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = updatePatientSchema.safeParse({
    clinicId: formData.get("clinicId"),
    patientId: formData.get("patientId"),
    ...patientInput(formData),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const input = parsed.data;
  if (input.dob > manilaIsoDate(new Date()))
    return { fieldErrors: { dob: "errors.dateInFuture" } };

  const { supabase, member } = await requireClinic(input.clinicId);
  if (!canRegister(member.roles)) return { error: "errors.notAllowed" };

  const { data, error } = await supabase
    .from("patients")
    .update({
      first_name: input.firstName,
      middle_name: input.middleName ?? null,
      last_name: input.lastName,
      sex: input.sex,
      dob: input.dob,
      birth_weight_g: input.birthWeightG ?? null,
      birth_length_cm: input.birthLengthCm ?? null,
      gestational_age_weeks: input.gestationalAgeWeeks ?? null,
      gestational_age_days: input.gestationalAgeDays ?? null,
      blood_type: input.bloodType ?? null,
      allergies: input.allergies,
      notes: input.notes ?? null,
    })
    .eq("id", input.patientId)
    .eq("clinic_id", input.clinicId)
    .select("id");
  if (error || data.length !== 1) {
    log.error("patient.update_failed", error, {
      patientId: input.patientId,
      code: error?.code ?? "unknown",
    });
    return { error: "errors.generic" };
  }

  await recordAudit(supabase, {
    clinicId: input.clinicId,
    action: "update",
    entity: "patients",
    entityId: input.patientId,
  });
  redirect(`/c/${input.clinicId}/patients/${input.patientId}`);
}

export async function addGuardian(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = addGuardianSchema.safeParse({
    clinicId: formData.get("clinicId"),
    patientId: formData.get("patientId"),
    ...guardianInput(formData),
    isPrimary: formData.get("isPrimary") === "on",
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const input = parsed.data;

  const { supabase, member } = await requireClinic(input.clinicId);
  if (!canRegister(member.roles)) return { error: "errors.notAllowed" };

  const { data: guardianId, error } = await supabase.rpc("link_guardian", {
    p_clinic_id: input.clinicId,
    p_patient_id: input.patientId,
    p_full_name: input.guardianName,
    p_relationship: input.guardianRelationship,
    p_mobile: input.guardianMobile,
    p_email: input.guardianEmail,
    p_reminder_consent: input.reminderConsent,
    p_is_primary: input.isPrimary,
  });
  if (error || !guardianId) {
    log.error("guardian.link_failed", error, {
      patientId: input.patientId,
      code: error?.code ?? "unknown",
    });
    return { error: "errors.generic" };
  }

  await recordAudit(supabase, {
    clinicId: input.clinicId,
    action: "update",
    entity: "patients",
    entityId: input.patientId,
    metadata: { change: "guardian_linked", guardianId },
  });
  revalidatePath(`/c/${input.clinicId}/patients/${input.patientId}`);
  return { success: "common.saved" };
}

export async function updateConsent(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = updateConsentSchema.safeParse({
    clinicId: formData.get("clinicId"),
    patientId: formData.get("patientId"),
    guardianId: formData.get("guardianId"),
    reminderConsent: formData.get("reminderConsent") === "true",
  });
  if (!parsed.success) return { error: "errors.invalid" };
  const input = parsed.data;

  const { supabase, member } = await requireClinic(input.clinicId);
  if (!canRegister(member.roles)) return { error: "errors.notAllowed" };

  // The database stamps who recorded the change and when.
  const { data, error } = await supabase
    .from("guardians")
    .update({ reminder_consent: input.reminderConsent })
    .eq("id", input.guardianId)
    .eq("clinic_id", input.clinicId)
    .select("id");
  if (error || data.length !== 1) return { error: "errors.generic" };

  await recordAudit(supabase, {
    clinicId: input.clinicId,
    action: "update",
    entity: "guardians",
    entityId: input.guardianId,
    metadata: { change: "reminder_consent", value: input.reminderConsent },
  });
  revalidatePath(`/c/${input.clinicId}/patients/${input.patientId}`);
  return { success: "common.saved" };
}

export type GuardianMatch = { name: string; children: string[] } | null;

/** Sibling detection: is a guardian with this mobile already on file in this clinic? */
export async function lookupGuardian(
  clinicId: string,
  mobile: string,
): Promise<GuardianMatch> {
  const parsed = lookupGuardianSchema.safeParse({ clinicId, mobile });
  if (!parsed.success || !parsed.data.mobile) return null;

  const { supabase } = await requireClinic(parsed.data.clinicId);
  const { data } = await supabase
    .from("guardians")
    .select("full_name, patient_guardians(patients(first_name, deleted_at))")
    .eq("clinic_id", parsed.data.clinicId)
    .eq("mobile", parsed.data.mobile)
    .is("deleted_at", null)
    .maybeSingle();
  if (!data) return null;

  return {
    name: data.full_name,
    children: data.patient_guardians
      .map((link) => link.patients)
      .filter((patient) => patient && !patient.deleted_at)
      .map((patient) => patient!.first_name),
  };
}
