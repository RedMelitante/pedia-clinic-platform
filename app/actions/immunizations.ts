"use server";

import { revalidatePath } from "next/cache";

import { recordAudit } from "@/lib/audit";
import { requireClinic } from "@/lib/auth";
import { loadSchedules, vaccineOptions } from "@/lib/clinical/immunization-data";
import { log } from "@/lib/log";
import { can } from "@/lib/roles";
import { manilaIsoDate } from "@/lib/time";
import { fieldErrors, type FormState } from "@/lib/validation/common";
import { doseActionSchema, recordDoseSchema } from "@/lib/validation/immunization";

const text = (formData: FormData, key: string) => String(formData.get(key) ?? "");

export async function recordDose(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = recordDoseSchema.safeParse({
    clinicId: formData.get("clinicId"),
    patientId: formData.get("patientId"),
    vaccineCode: text(formData, "vaccineCode"),
    vaccineName: text(formData, "vaccineName"),
    doseLabel: text(formData, "doseLabel"),
    givenOn: text(formData, "givenOn"),
    source: formData.get("source") || undefined,
    isHistorical: formData.get("isHistorical") === "on",
    productName: text(formData, "productName"),
    lotNo: text(formData, "lotNo"),
    expiryDate: text(formData, "expiryDate"),
    site: text(formData, "site"),
    route: text(formData, "route"),
    notes: text(formData, "notes"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const input = parsed.data;

  const { supabase, member } = await requireClinic(input.clinicId);
  const isDoctor = can.recordClinicDose(member.roles);
  if (!isDoctor && !can.encodeHistoricalDose(member.roles))
    return { error: "errors.notAllowed" };
  if (!isDoctor && !input.isHistorical) return { error: "errors.doseDoctorOnly" };

  const { data: patient } = await supabase
    .from("patients")
    .select("id, dob")
    .eq("id", input.patientId)
    .eq("clinic_id", input.clinicId)
    .is("deleted_at", null)
    .maybeSingle();
  if (!patient) return { error: "errors.generic" };
  const today = manilaIsoDate(new Date());
  if (input.givenOn > today) return { fieldErrors: { givenOn: "errors.doseInFuture" } };
  if (input.givenOn < patient.dob)
    return { fieldErrors: { givenOn: "errors.doseBeforeBirth" } };
  if (!input.isHistorical && input.givenOn !== today)
    return { fieldErrors: { givenOn: "errors.clinicDoseToday" } };

  // A vaccine code is accepted only from a signed-off schedule, and the
  // name then comes from that schedule (CLAUDE.md rule 4).
  let vaccineName = input.vaccineName;
  if (input.vaccineCode) {
    const option = vaccineOptions(await loadSchedules()).find(
      (item) => item.code === input.vaccineCode,
    );
    if (!option) return { fieldErrors: { vaccineCode: "errors.invalid" } };
    vaccineName = option.name;
  }
  if (!vaccineName) return { fieldErrors: { vaccineName: "errors.required" } };

  // A dose given today by the doctor joins the child's open visit, if any.
  let visitId: string | null = null;
  if (isDoctor && !input.isHistorical) {
    const { data: openVisit } = await supabase
      .from("visits")
      .select("id")
      .eq("clinic_id", input.clinicId)
      .eq("patient_id", input.patientId)
      .eq("status", "open")
      .is("deleted_at", null)
      .maybeSingle();
    visitId = openVisit?.id ?? null;
  }

  const { data, error } = await supabase
    .from("immunizations")
    .insert({
      clinic_id: input.clinicId,
      patient_id: input.patientId,
      visit_id: visitId,
      vaccine_code: input.vaccineCode ?? null,
      vaccine_name: vaccineName,
      dose_label: input.doseLabel ?? null,
      given_on: input.givenOn,
      source: input.source,
      is_historical: input.isHistorical,
      product_name: input.productName ?? null,
      lot_no: input.lotNo ?? null,
      expiry_date: input.expiryDate ?? null,
      site: input.site ?? null,
      route: input.route ?? null,
      notes: input.notes ?? null,
    })
    .select("id")
    .single();
  if (error) {
    log.error("immunization.record_failed", error, {
      clinicId: input.clinicId,
      patientId: input.patientId,
      code: error.code,
    });
    return { error: "errors.generic" };
  }
  await recordAudit(supabase, {
    clinicId: input.clinicId,
    action: "create",
    entity: "immunizations",
    entityId: data.id,
    metadata: { historical: input.isHistorical },
  });
  revalidatePath(`/c/${input.clinicId}/patients/${input.patientId}`, "layout");
  return { success: "immunizations.saved" };
}

async function doctorDoseUpdate(
  formData: FormData,
  change: "verify" | "remove",
): Promise<FormState> {
  const parsed = doseActionSchema.safeParse({
    clinicId: formData.get("clinicId"),
    patientId: formData.get("patientId"),
    doseId: formData.get("doseId"),
  });
  if (!parsed.success) return { error: "errors.invalid" };
  const input = parsed.data;

  const { supabase, member } = await requireClinic(input.clinicId);
  if (!can.recordClinicDose(member.roles)) return { error: "errors.notAllowed" };

  const now = new Date().toISOString();
  const query = supabase
    .from("immunizations")
    .update(change === "verify" ? { verified_at: now } : { deleted_at: now })
    .eq("id", input.doseId)
    .eq("clinic_id", input.clinicId)
    .eq("patient_id", input.patientId)
    .is("deleted_at", null);
  const { data, error } = await (
    change === "verify" ? query.is("verified_at", null) : query
  )
    .select("id")
    .maybeSingle();
  if (error || !data) {
    if (error?.code === "42501") return { error: "errors.visitLocked" };
    log.error("immunization.update_failed", error, {
      clinicId: input.clinicId,
      doseId: input.doseId,
      code: error?.code ?? "not_found",
    });
    return { error: "errors.generic" };
  }
  await recordAudit(supabase, {
    clinicId: input.clinicId,
    action: change === "verify" ? "update" : "delete",
    entity: "immunizations",
    entityId: input.doseId,
    metadata: { change },
  });
  revalidatePath(`/c/${input.clinicId}/patients/${input.patientId}`, "layout");
  return {};
}

/** A doctor confirms a past dose that a secretary encoded (D1). */
export async function verifyDose(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return doctorDoseUpdate(formData, "verify");
}

/** Take a wrong entry off the record (kept in the database, never hard-deleted). */
export async function removeDose(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return doctorDoseUpdate(formData, "remove");
}
