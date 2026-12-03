"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { recordAudit } from "@/lib/audit";
import { requireClinic } from "@/lib/auth";
import { loadIcd10 } from "@/lib/clinical/reference";
import { log } from "@/lib/log";
import { can } from "@/lib/roles";
import { fieldErrors, safeNextPath, type FormState } from "@/lib/validation/common";
import {
  addendumSchema,
  diagnosisSchema,
  kgToGrams,
  NOTE_SECTION_MAX,
  removeDiagnosisSchema,
  removeVitalsSchema,
  saveNoteSchema,
  startVisitSchema,
  templateSchema,
  vitalsSchema,
} from "@/lib/validation/visit";
import {
  blankNote,
  parseNote,
  resolveTemplate,
  sectionsFromLines,
} from "@/lib/visit-templates";

const text = (formData: FormData, key: string) => String(formData.get(key) ?? "");
const visitPath = (clinicId: string, patientId: string, visitId: string) =>
  `/c/${clinicId}/patients/${patientId}/visits/${visitId}`;

export async function startVisit(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = startVisitSchema.safeParse({
    clinicId: formData.get("clinicId"),
    patientId: formData.get("patientId"),
    visitType: formData.get("visitType") || undefined,
    queueEntryId: text(formData, "queueEntryId"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const input = parsed.data;

  const { supabase, member } = await requireClinic(input.clinicId);
  if (!can.writeClinicalNotes(member.roles)) return { error: "errors.notAllowed" };

  const { data: template } = await supabase
    .from("visit_templates")
    .select("sections")
    .eq("clinic_id", input.clinicId)
    .eq("visit_type", input.visitType)
    .maybeSingle();
  const note = blankNote(resolveTemplate(input.visitType, template?.sections));

  // The SQL function creates the visit, attaches today's vitals and writes the audit row.
  const { data: visitId, error } = await supabase.rpc("start_visit", {
    p_clinic_id: input.clinicId,
    p_patient_id: input.patientId,
    p_visit_type: input.visitType,
    p_note: note,
    p_queue_entry_id: input.queueEntryId,
  });
  if (error || !visitId) {
    log.error("visit.start_failed", error, {
      clinicId: input.clinicId,
      patientId: input.patientId,
      code: error?.code ?? "unknown",
    });
    return { error: "errors.generic" };
  }
  redirect(visitPath(input.clinicId, input.patientId, visitId));
}

export async function saveVisitNote(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = saveNoteSchema.safeParse({
    clinicId: formData.get("clinicId"),
    visitId: formData.get("visitId"),
    lock: formData.get("lock") === "on",
  });
  if (!parsed.success) return { error: "errors.invalid" };
  const input = parsed.data;

  const { supabase, member } = await requireClinic(input.clinicId);
  if (!can.writeClinicalNotes(member.roles)) return { error: "errors.notAllowed" };

  const { data: visit } = await supabase
    .from("visits")
    .select("id, patient_id, status, note")
    .eq("id", input.visitId)
    .eq("clinic_id", input.clinicId)
    .is("deleted_at", null)
    .maybeSingle();
  if (!visit) return { error: "errors.generic" };
  if (visit.status === "locked") return { error: "errors.visitLocked" };

  // Headings stay as they were when the visit started; only the text changes.
  const errors: Record<string, "errors.tooLong"> = {};
  const sections = parseNote(visit.note).map((section) => {
    const value = text(formData, `section:${section.key}`).replace(/\r\n/g, "\n").trim();
    if (value.length > NOTE_SECTION_MAX)
      errors[`section:${section.key}`] = "errors.tooLong";
    return { ...section, text: value };
  });
  if (Object.keys(errors).length > 0) return { fieldErrors: errors };

  const { data, error } = await supabase
    .from("visits")
    .update({
      note: { sections },
      ...(input.lock ? { status: "locked" as const } : {}),
    })
    .eq("id", input.visitId)
    .eq("clinic_id", input.clinicId)
    .eq("status", "open")
    .select("id")
    .maybeSingle();
  if (error || !data) {
    log.error("visit.save_failed", error, {
      clinicId: input.clinicId,
      visitId: input.visitId,
      code: error?.code ?? "not_found",
    });
    return { error: "errors.generic" };
  }
  await recordAudit(supabase, {
    clinicId: input.clinicId,
    action: "update",
    entity: "visits",
    entityId: input.visitId,
    metadata: { locked: input.lock },
  });
  revalidatePath(visitPath(input.clinicId, visit.patient_id, input.visitId));
  return { success: input.lock ? "visits.lockedSaved" : "common.saved" };
}

export async function addAddendum(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = addendumSchema.safeParse({
    clinicId: formData.get("clinicId"),
    visitId: formData.get("visitId"),
    body: text(formData, "body"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const input = parsed.data;

  const { supabase, member } = await requireClinic(input.clinicId);
  if (!can.writeClinicalNotes(member.roles)) return { error: "errors.notAllowed" };

  const { data, error } = await supabase
    .from("visit_addenda")
    .insert({ clinic_id: input.clinicId, visit_id: input.visitId, body: input.body })
    .select("id")
    .single();
  if (error) {
    log.error("visit.addendum_failed", error, {
      clinicId: input.clinicId,
      visitId: input.visitId,
      code: error.code,
    });
    return { error: "errors.generic" };
  }
  await recordAudit(supabase, {
    clinicId: input.clinicId,
    action: "create",
    entity: "visit_addenda",
    entityId: data.id,
    metadata: { visitId: input.visitId },
  });
  revalidatePath(`/c/${input.clinicId}/patients`, "layout");
  return { success: "visits.addendumSaved" };
}

export async function saveVitals(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = vitalsSchema.safeParse({
    clinicId: formData.get("clinicId"),
    patientId: formData.get("patientId"),
    weightKg: text(formData, "weightKg"),
    lengthCm: text(formData, "lengthCm"),
    heightCm: text(formData, "heightCm"),
    headCircCm: text(formData, "headCircCm"),
    tempC: text(formData, "tempC"),
    heartRate: text(formData, "heartRate"),
    respRate: text(formData, "respRate"),
    o2Sat: text(formData, "o2Sat"),
  });
  if (!parsed.success) {
    const errors = fieldErrors(parsed.error);
    return errors.form ? { error: errors.form } : { fieldErrors: errors };
  }
  const input = parsed.data;

  const { supabase, member } = await requireClinic(input.clinicId);
  if (!can.recordVitals(member.roles)) return { error: "errors.notAllowed" };

  // Vitals join the child's open visit when there is one.
  const { data: openVisit } = await supabase
    .from("visits")
    .select("id")
    .eq("clinic_id", input.clinicId)
    .eq("patient_id", input.patientId)
    .eq("status", "open")
    .is("deleted_at", null)
    .maybeSingle();

  const { data, error } = await supabase
    .from("vitals")
    .insert({
      clinic_id: input.clinicId,
      patient_id: input.patientId,
      visit_id: openVisit?.id ?? null,
      weight_g: input.weightKg === undefined ? null : kgToGrams(input.weightKg),
      length_cm: input.lengthCm ?? null,
      height_cm: input.heightCm ?? null,
      head_circ_cm: input.headCircCm ?? null,
      temp_c: input.tempC ?? null,
      heart_rate: input.heartRate ?? null,
      resp_rate: input.respRate ?? null,
      o2_sat: input.o2Sat ?? null,
    })
    .select("id")
    .single();
  if (error) {
    log.error("vitals.save_failed", error, {
      clinicId: input.clinicId,
      patientId: input.patientId,
      code: error.code,
    });
    return { error: "errors.generic" };
  }
  await recordAudit(supabase, {
    clinicId: input.clinicId,
    action: "create",
    entity: "vitals",
    entityId: data.id,
  });
  revalidatePath(`/c/${input.clinicId}/patients/${input.patientId}`, "layout");
  const returnTo = formData.get("returnTo");
  if (typeof returnTo === "string" && returnTo.startsWith(`/c/${input.clinicId}/`)) {
    redirect(safeNextPath(returnTo, `/c/${input.clinicId}`));
  }
  return { success: "common.saved" };
}

/** Take a wrong entry off the record (kept in the database, never hard-deleted). */
export async function removeVitals(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = removeVitalsSchema.safeParse({
    clinicId: formData.get("clinicId"),
    vitalsId: formData.get("vitalsId"),
  });
  if (!parsed.success) return { error: "errors.invalid" };
  const input = parsed.data;

  const { supabase, member } = await requireClinic(input.clinicId);
  if (!can.recordVitals(member.roles)) return { error: "errors.notAllowed" };

  const { data, error } = await supabase
    .from("vitals")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", input.vitalsId)
    .eq("clinic_id", input.clinicId)
    .is("deleted_at", null)
    .select("id, patient_id")
    .maybeSingle();
  if (error || !data) {
    if (error?.code === "42501") return { error: "errors.visitLocked" };
    log.error("vitals.remove_failed", error, {
      clinicId: input.clinicId,
      vitalsId: input.vitalsId,
      code: error?.code ?? "not_found",
    });
    return { error: "errors.generic" };
  }
  await recordAudit(supabase, {
    clinicId: input.clinicId,
    action: "delete",
    entity: "vitals",
    entityId: input.vitalsId,
  });
  revalidatePath(`/c/${input.clinicId}/patients/${data.patient_id}`, "layout");
  return {};
}

export async function addDiagnosis(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = diagnosisSchema.safeParse({
    clinicId: formData.get("clinicId"),
    visitId: formData.get("visitId"),
    description: text(formData, "description"),
    icd10Code: text(formData, "icd10Code"),
    isPrimary: formData.get("isPrimary") === "on",
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const input = parsed.data;

  const { supabase, member } = await requireClinic(input.clinicId);
  if (!can.writeClinicalNotes(member.roles)) return { error: "errors.notAllowed" };

  // A code is accepted only if it is in the signed-off ICD-10 list, and the
  // description then comes from that list too (CLAUDE.md rule 4).
  let description = input.description;
  if (input.icd10Code) {
    const list = await loadIcd10();
    const entry = list.available
      ? list.entries.find((item) => item.code === input.icd10Code)
      : undefined;
    if (!entry) return { error: "errors.icdUnknown" };
    description = entry.description;
  }

  const { data, error } = await supabase
    .from("diagnoses")
    .insert({
      clinic_id: input.clinicId,
      visit_id: input.visitId,
      description,
      icd10_code: input.icd10Code ?? null,
      is_primary: input.isPrimary,
    })
    .select("id")
    .single();
  if (error) {
    if (error.code === "42501") return { error: "errors.visitLocked" };
    log.error("diagnosis.add_failed", error, {
      clinicId: input.clinicId,
      visitId: input.visitId,
      code: error.code,
    });
    return { error: "errors.generic" };
  }
  await recordAudit(supabase, {
    clinicId: input.clinicId,
    action: "create",
    entity: "diagnoses",
    entityId: data.id,
    metadata: { visitId: input.visitId },
  });
  revalidatePath(`/c/${input.clinicId}/patients`, "layout");
  return {};
}

export async function removeDiagnosis(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = removeDiagnosisSchema.safeParse({
    clinicId: formData.get("clinicId"),
    visitId: formData.get("visitId"),
    diagnosisId: formData.get("diagnosisId"),
  });
  if (!parsed.success) return { error: "errors.invalid" };
  const input = parsed.data;

  const { supabase, member } = await requireClinic(input.clinicId);
  if (!can.writeClinicalNotes(member.roles)) return { error: "errors.notAllowed" };

  const { data, error } = await supabase
    .from("diagnoses")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", input.diagnosisId)
    .eq("visit_id", input.visitId)
    .eq("clinic_id", input.clinicId)
    .is("deleted_at", null)
    .select("id")
    .maybeSingle();
  if (error || !data) {
    if (error?.code === "42501") return { error: "errors.visitLocked" };
    log.error("diagnosis.remove_failed", error, {
      clinicId: input.clinicId,
      diagnosisId: input.diagnosisId,
      code: error?.code ?? "not_found",
    });
    return { error: "errors.generic" };
  }
  await recordAudit(supabase, {
    clinicId: input.clinicId,
    action: "delete",
    entity: "diagnoses",
    entityId: input.diagnosisId,
    metadata: { visitId: input.visitId },
  });
  revalidatePath(`/c/${input.clinicId}/patients`, "layout");
  return {};
}

export async function saveTemplate(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = templateSchema.safeParse({
    clinicId: formData.get("clinicId"),
    visitType: formData.get("visitType"),
    headings: text(formData, "headings"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const input = parsed.data;

  const { supabase, user, member } = await requireClinic(input.clinicId);
  if (!can.writeClinicalNotes(member.roles)) return { error: "errors.notAllowed" };

  const sections = sectionsFromLines(input.headings);
  if (sections.length === 0) return { fieldErrors: { headings: "errors.required" } };
  if (sections.length > 20 || sections.some((section) => section.label.length > 80))
    return { fieldErrors: { headings: "errors.tooLong" } };

  const { data, error } = await supabase
    .from("visit_templates")
    .upsert(
      {
        clinic_id: input.clinicId,
        visit_type: input.visitType,
        sections,
        updated_by: user.id,
      },
      { onConflict: "clinic_id,visit_type" },
    )
    .select("id")
    .single();
  if (error) {
    log.error("template.save_failed", error, {
      clinicId: input.clinicId,
      code: error.code,
    });
    return { error: "errors.generic" };
  }
  await recordAudit(supabase, {
    clinicId: input.clinicId,
    action: "update",
    entity: "visit_templates",
    entityId: data.id,
    metadata: { visitType: input.visitType },
  });
  revalidatePath(`/c/${input.clinicId}/settings/templates`);
  return { success: "common.saved" };
}
