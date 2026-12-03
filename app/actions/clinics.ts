"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { recordAudit } from "@/lib/audit";
import { requireClinic, requireUser } from "@/lib/auth";
import { log } from "@/lib/log";
import { can } from "@/lib/roles";
import {
  acceptInviteSchema,
  createClinicSchema,
  inviteSchema,
  revokeInviteSchema,
  updateClinicSchema,
  updateMemberSchema,
} from "@/lib/validation/clinic";
import { fieldErrors, type FormState } from "@/lib/validation/common";

export async function createClinic(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = createClinicSchema.safeParse({
    name: formData.get("name"),
    displayName: formData.get("displayName"),
    isDoctor: formData.get("isDoctor") === "on",
    address: formData.get("address") ?? "",
    phone: formData.get("phone") ?? "",
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  const { supabase } = await requireUser();
  const { data: clinicId, error } = await supabase.rpc("create_clinic", {
    p_name: parsed.data.name,
    p_display_name: parsed.data.displayName,
    p_is_doctor: parsed.data.isDoctor,
    p_address: parsed.data.address,
    p_phone: parsed.data.phone,
  });
  if (error || !clinicId) {
    log.error("clinic.create_failed", error, { code: error?.code ?? "unknown" });
    return { error: "errors.generic" };
  }
  redirect(`/c/${clinicId}`);
}

export async function updateClinic(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = updateClinicSchema.safeParse({
    clinicId: formData.get("clinicId"),
    name: formData.get("name"),
    address: formData.get("address") ?? "",
    phone: formData.get("phone") ?? "",
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  const { supabase, member } = await requireClinic(parsed.data.clinicId);
  if (!can.manageClinic(member.roles)) return { error: "errors.notAllowed" };

  const { data, error } = await supabase
    .from("clinics")
    .update({
      name: parsed.data.name,
      address: parsed.data.address ?? null,
      phone: parsed.data.phone ?? null,
    })
    .eq("id", parsed.data.clinicId)
    .select("id");
  if (error || data.length !== 1) return { error: "errors.generic" };

  await recordAudit(supabase, {
    clinicId: parsed.data.clinicId,
    action: "update",
    entity: "clinics",
    entityId: parsed.data.clinicId,
  });
  revalidatePath(`/c/${parsed.data.clinicId}`, "layout");
  return { success: "common.saved" };
}

export async function inviteStaff(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = inviteSchema.safeParse({
    clinicId: formData.get("clinicId"),
    email: formData.get("email"),
    roles: formData.getAll("roles"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  const { supabase, member } = await requireClinic(parsed.data.clinicId);
  if (!can.manageClinic(member.roles)) return { error: "errors.notAllowed" };

  const { data: token, error } = await supabase.rpc("create_invite", {
    p_clinic_id: parsed.data.clinicId,
    p_email: parsed.data.email,
    p_roles: parsed.data.roles,
  });
  if (error || !token) {
    log.error("invite.create_failed", error, { code: error?.code ?? "unknown" });
    return { error: "errors.generic" };
  }

  const requestHeaders = await headers();
  const origin =
    requestHeaders.get("origin") ??
    `https://${requestHeaders.get("host") ?? "localhost"}`;
  revalidatePath(`/c/${parsed.data.clinicId}/settings`);
  return { success: "settings.inviteCreated", detail: `${origin}/invite/${token}` };
}

export async function revokeInvite(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = revokeInviteSchema.safeParse({
    clinicId: formData.get("clinicId"),
    inviteId: formData.get("inviteId"),
  });
  if (!parsed.success) return { error: "errors.invalid" };

  const { supabase, member } = await requireClinic(parsed.data.clinicId);
  if (!can.manageClinic(member.roles)) return { error: "errors.notAllowed" };

  const { data, error } = await supabase
    .from("clinic_invites")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", parsed.data.inviteId)
    .eq("clinic_id", parsed.data.clinicId)
    .select("id");
  if (error || data.length !== 1) return { error: "errors.generic" };

  await recordAudit(supabase, {
    clinicId: parsed.data.clinicId,
    action: "update",
    entity: "clinic_invites",
    entityId: parsed.data.inviteId,
    metadata: { change: "revoked" },
  });
  revalidatePath(`/c/${parsed.data.clinicId}/settings`);
  return { success: "settings.revoked" };
}

export async function updateMember(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = updateMemberSchema.safeParse({
    clinicId: formData.get("clinicId"),
    memberId: formData.get("memberId"),
    roles: formData.getAll("roles"),
    status: formData.get("status"),
  });
  if (!parsed.success) {
    const errors = fieldErrors(parsed.error);
    return { error: errors.roles ?? "errors.invalid" };
  }

  const { supabase, member } = await requireClinic(parsed.data.clinicId);
  if (!can.manageClinic(member.roles)) return { error: "errors.notAllowed" };

  const { data, error } = await supabase
    .from("clinic_members")
    .update({ roles: parsed.data.roles, status: parsed.data.status })
    .eq("id", parsed.data.memberId)
    .eq("clinic_id", parsed.data.clinicId)
    .select("id");
  if (error?.code === "23514") return { error: "errors.lastOwner" };
  if (error || data.length !== 1) return { error: "errors.generic" };

  await recordAudit(supabase, {
    clinicId: parsed.data.clinicId,
    action: "update",
    entity: "clinic_members",
    entityId: parsed.data.memberId,
    metadata: { status: parsed.data.status, roles: parsed.data.roles.join("+") },
  });
  revalidatePath(`/c/${parsed.data.clinicId}/settings`);
  return { success: "common.saved" };
}

export async function acceptInvite(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = acceptInviteSchema.safeParse({
    token: formData.get("token"),
    displayName: formData.get("displayName"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  const { supabase } = await requireUser();
  const { data: clinicId, error } = await supabase.rpc("accept_invite", {
    p_token: parsed.data.token,
    p_display_name: parsed.data.displayName,
  });
  if (error?.code === "42501") return { error: "errors.inviteWrongEmail" };
  if (error || !clinicId) return { error: "errors.inviteInvalid" };
  redirect(`/c/${clinicId}`);
}
