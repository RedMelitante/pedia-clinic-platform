import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/db/types";

type Client = SupabaseClient<Database>;

export type DoctorOption = { userId: string; name: string };

/** Active doctors of a clinic, for pickers and for showing who a booking is with. */
export async function listDoctors(
  supabase: Client,
  clinicId: string,
): Promise<DoctorOption[]> {
  const { data } = await supabase
    .from("clinic_members")
    .select("user_id, display_name")
    .eq("clinic_id", clinicId)
    .eq("status", "active")
    .contains("roles", ["doctor"])
    .order("display_name");
  return (data ?? []).map((row) => ({ userId: row.user_id, name: row.display_name }));
}

export type SiblingRow = {
  id: string;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  dob: string;
};

/** Other children who share a guardian with this child. */
export async function listSiblings(
  supabase: Client,
  patientId: string,
): Promise<SiblingRow[]> {
  const { data: own } = await supabase
    .from("patient_guardians")
    .select("guardian_id")
    .eq("patient_id", patientId)
    .is("deleted_at", null);
  const guardianIds = (own ?? []).map((row) => row.guardian_id);
  if (guardianIds.length === 0) return [];

  const { data } = await supabase
    .from("patient_guardians")
    .select("patients(id, first_name, middle_name, last_name, dob, deleted_at)")
    .in("guardian_id", guardianIds)
    .neq("patient_id", patientId)
    .is("deleted_at", null);
  const byId = new Map<string, SiblingRow>();
  for (const link of data ?? []) {
    const sibling = link.patients;
    if (sibling && !sibling.deleted_at) {
      byId.set(sibling.id, {
        id: sibling.id,
        first_name: sibling.first_name,
        middle_name: sibling.middle_name,
        last_name: sibling.last_name,
        dob: sibling.dob,
      });
    }
  }
  return [...byId.values()];
}

/** Display names of everyone who has been a member of the clinic, by user id. */
export async function listMemberNames(
  supabase: Client,
  clinicId: string,
): Promise<Map<string, string>> {
  const { data } = await supabase
    .from("clinic_members")
    .select("user_id, display_name")
    .eq("clinic_id", clinicId);
  return new Map((data ?? []).map((row) => [row.user_id, row.display_name]));
}

/**
 * A doctor's printed header, and a short-lived link to their signature image.
 * Storage only lets a doctor read their own signature, so the link is absent
 * when someone else opens the page (they sign by hand).
 */
export async function loadDoctorHeader(
  supabase: Client,
  doctorId: string,
  viewerId: string,
) {
  const { data: profile } = await supabase
    .from("doctor_profiles")
    .select("full_name, specialty, prc_no, ptr_no, s2_no, signature_path")
    .eq("user_id", doctorId)
    .maybeSingle();
  if (!profile) return undefined;
  const signatureUrl =
    viewerId === doctorId && profile.signature_path
      ? (
          await supabase.storage
            .from("signatures")
            .createSignedUrl(profile.signature_path, 120)
        ).data?.signedUrl
      : undefined;
  return {
    doctor: {
      fullName: profile.full_name,
      specialty: profile.specialty,
      prcNo: profile.prc_no,
      ptrNo: profile.ptr_no,
      s2No: profile.s2_no,
    },
    signatureUrl,
  };
}
