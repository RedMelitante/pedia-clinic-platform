"use server";

import { randomUUID } from "node:crypto";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { recordAudit } from "@/lib/audit";
import { requireClinic } from "@/lib/auth";
import { log } from "@/lib/log";
import { can } from "@/lib/roles";
import { fieldErrors, type FormState } from "@/lib/validation/common";
import {
  ATTACHMENT_MAX_BYTES,
  ATTACHMENT_TYPES,
  certificateTemplateSchema,
  documentRefSchema,
  issueCertificateSchema,
  safeFileName,
  uploadAttachmentSchema,
} from "@/lib/validation/document";

const text = (formData: FormData, key: string) => String(formData.get(key) ?? "");

const TITLES = {
  med_cert: "Medical certificate",
  fit_to_school: "Fit-to-school certificate",
  clearance: "Medical clearance",
} as const;

export async function issueCertificate(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = issueCertificateSchema.safeParse({
    clinicId: formData.get("clinicId"),
    patientId: formData.get("patientId"),
    type: formData.get("type"),
    body: text(formData, "body").replace(/\r\n/g, "\n"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const input = parsed.data;

  const { supabase, member } = await requireClinic(input.clinicId);
  if (!can.writeClinicalNotes(member.roles)) return { error: "errors.notAllowed" };

  const { data, error } = await supabase
    .from("documents")
    .insert({
      clinic_id: input.clinicId,
      patient_id: input.patientId,
      type: input.type,
      title: TITLES[input.type],
      body: input.body,
    })
    .select("id")
    .single();
  if (error) {
    if (error.code === "23514") return { error: "errors.prcMissing" };
    log.error("document.issue_failed", error, {
      clinicId: input.clinicId,
      patientId: input.patientId,
      code: error.code,
    });
    return { error: "errors.generic" };
  }
  await recordAudit(supabase, {
    clinicId: input.clinicId,
    action: "create",
    entity: "documents",
    entityId: data.id,
    metadata: { type: input.type },
  });
  redirect(`/c/${input.clinicId}/patients/${input.patientId}/documents/${data.id}`);
}

export async function uploadAttachment(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = uploadAttachmentSchema.safeParse({
    clinicId: formData.get("clinicId"),
    patientId: formData.get("patientId"),
    title: text(formData, "title"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const input = parsed.data;

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0)
    return { fieldErrors: { file: "errors.required" } };
  if (file.size > ATTACHMENT_MAX_BYTES)
    return { fieldErrors: { file: "errors.attachmentTooLarge" } };
  const type = ATTACHMENT_TYPES.find((allowed) => allowed === file.type);
  if (!type) return { fieldErrors: { file: "errors.attachmentType" } };

  const { supabase, member } = await requireClinic(input.clinicId);
  if (!can.recordVitals(member.roles)) return { error: "errors.notAllowed" };

  const path = `${input.clinicId}/${input.patientId}/${randomUUID()}-${safeFileName(file.name)}`;
  const { error: uploadError } = await supabase.storage
    .from("attachments")
    .upload(path, file, { contentType: type, upsert: false });
  if (uploadError) {
    log.error("document.upload_failed", uploadError, {
      clinicId: input.clinicId,
      patientId: input.patientId,
    });
    return { fieldErrors: { file: "errors.uploadFailed" } };
  }

  const { data, error } = await supabase
    .from("documents")
    .insert({
      clinic_id: input.clinicId,
      patient_id: input.patientId,
      type: "attachment",
      title: input.title,
      file_path: path,
      file_mime: type,
      file_size: file.size,
    })
    .select("id")
    .single();
  if (error) {
    log.error("document.attach_failed", error, {
      clinicId: input.clinicId,
      patientId: input.patientId,
      code: error.code,
    });
    return { error: "errors.generic" };
  }
  await recordAudit(supabase, {
    clinicId: input.clinicId,
    action: "create",
    entity: "documents",
    entityId: data.id,
    metadata: { type: "attachment" },
  });
  revalidatePath(`/c/${input.clinicId}/patients/${input.patientId}`);
  return { success: "documents.uploaded" };
}

/** Take a document off the record (kept in the database and storage). */
export async function removeDocument(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = documentRefSchema.safeParse({
    clinicId: formData.get("clinicId"),
    patientId: formData.get("patientId"),
    documentId: formData.get("documentId"),
  });
  if (!parsed.success) return { error: "errors.invalid" };
  const input = parsed.data;

  const { supabase, member } = await requireClinic(input.clinicId);
  if (!can.writeClinicalNotes(member.roles)) return { error: "errors.notAllowed" };

  const { data, error } = await supabase
    .from("documents")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", input.documentId)
    .eq("clinic_id", input.clinicId)
    .eq("patient_id", input.patientId)
    .is("deleted_at", null)
    .select("id")
    .maybeSingle();
  if (error || !data) return { error: "errors.generic" };
  await recordAudit(supabase, {
    clinicId: input.clinicId,
    action: "delete",
    entity: "documents",
    entityId: input.documentId,
  });
  revalidatePath(`/c/${input.clinicId}/patients/${input.patientId}`);
  return {};
}

export async function saveCertificateTemplate(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = certificateTemplateSchema.safeParse({
    clinicId: formData.get("clinicId"),
    type: formData.get("type"),
    body: text(formData, "body").replace(/\r\n/g, "\n"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const input = parsed.data;

  const { supabase, user, member } = await requireClinic(input.clinicId);
  if (!can.writeClinicalNotes(member.roles)) return { error: "errors.notAllowed" };

  const { data, error } = await supabase
    .from("document_templates")
    .upsert(
      {
        clinic_id: input.clinicId,
        type: input.type,
        body: input.body,
        updated_by: user.id,
      },
      { onConflict: "clinic_id,type" },
    )
    .select("id")
    .single();
  if (error) {
    log.error("document.template_failed", error, {
      clinicId: input.clinicId,
      code: error.code,
    });
    return { error: "errors.generic" };
  }
  await recordAudit(supabase, {
    clinicId: input.clinicId,
    action: "update",
    entity: "document_templates",
    entityId: data.id,
    metadata: { type: input.type },
  });
  revalidatePath(`/c/${input.clinicId}/settings/templates`);
  return { success: "common.saved" };
}
