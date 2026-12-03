import { notFound, redirect } from "next/navigation";

import { createClient } from "@/lib/db/server";
import { requiresMfa } from "@/lib/roles";
import type { ClinicRole } from "@/lib/validation/clinic";
import { uuidSchema } from "@/lib/validation/common";

/** The signed-in user, or a redirect to the sign-in page. */
export async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  return { supabase, user };
}

export type Membership = {
  memberId: string;
  clinicId: string;
  clinicName: string;
  roles: ClinicRole[];
  displayName: string;
};

/** Clinics the signed-in user is an active member of. */
export async function listMemberships(): Promise<Membership[]> {
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase
    .from("clinic_members")
    .select("id, clinic_id, roles, display_name, clinics(name)")
    .eq("user_id", user.id)
    .eq("status", "active")
    .order("created_at");
  if (error) throw new Error("Could not load clinics");
  return data.map((row) => ({
    memberId: row.id,
    clinicId: row.clinic_id,
    clinicName: row.clinics?.name ?? "",
    roles: row.roles,
    displayName: row.display_name,
  }));
}

/** True when the current session passed two-step sign-in. */
export async function hasSecondFactor(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<boolean> {
  const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  return data?.currentLevel === "aal2";
}

/**
 * Gate for everything inside a clinic: the user must be an active member, and
 * owners and doctors must have completed two-step sign-in.
 */
export async function requireClinic(clinicId: string) {
  if (!uuidSchema.safeParse(clinicId).success) notFound();
  const { supabase, user } = await requireUser();

  const { data: member } = await supabase
    .from("clinic_members")
    .select("id, roles, display_name, clinics(id, name, address, phone)")
    .eq("clinic_id", clinicId)
    .eq("user_id", user.id)
    .eq("status", "active")
    .maybeSingle();
  if (!member || !member.clinics) notFound();

  if (requiresMfa(member.roles) && !(await hasSecondFactor(supabase))) {
    redirect(`/account/mfa?next=${encodeURIComponent(`/c/${clinicId}`)}`);
  }

  return {
    supabase,
    user,
    clinic: member.clinics,
    member: { id: member.id, roles: member.roles, displayName: member.display_name },
  };
}
