"use server";

import { revalidatePath } from "next/cache";

import { requireUser } from "@/lib/auth";
import { log } from "@/lib/log";
import {
  doctorProfileSchema,
  SIGNATURE_MAX_BYTES,
  SIGNATURE_TYPES,
} from "@/lib/validation/clinic";
import { fieldErrors, type FormState } from "@/lib/validation/common";

export async function saveDoctorProfile(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = doctorProfileSchema.safeParse({
    fullName: formData.get("fullName"),
    specialty: formData.get("specialty") ?? "",
    prcNo: formData.get("prcNo") ?? "",
    ptrNo: formData.get("ptrNo") ?? "",
    s2No: formData.get("s2No") ?? "",
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  const { supabase, user } = await requireUser();

  let signaturePath: string | undefined;
  const file = formData.get("signature");
  if (file instanceof File && file.size > 0) {
    if (file.size > SIGNATURE_MAX_BYTES)
      return { fieldErrors: { signature: "errors.fileTooLarge" } };
    const type = SIGNATURE_TYPES.find((allowed) => allowed === file.type);
    if (!type) return { fieldErrors: { signature: "errors.fileType" } };

    // Files live under the doctor's own folder; storage policies enforce that.
    signaturePath = `${user.id}/signature-${Date.now()}.${type === "image/png" ? "png" : "jpg"}`;
    const { error: uploadError } = await supabase.storage
      .from("signatures")
      .upload(signaturePath, file, { contentType: type, upsert: false });
    if (uploadError) {
      log.error("profile.signature_upload_failed", uploadError, { userId: user.id });
      return { fieldErrors: { signature: "errors.uploadFailed" } };
    }
  }

  const { error } = await supabase.from("doctor_profiles").upsert(
    {
      user_id: user.id,
      full_name: parsed.data.fullName,
      specialty: parsed.data.specialty ?? null,
      prc_no: parsed.data.prcNo ?? null,
      ptr_no: parsed.data.ptrNo ?? null,
      s2_no: parsed.data.s2No ?? null,
      ...(signaturePath ? { signature_path: signaturePath } : {}),
    },
    { onConflict: "user_id" },
  );
  if (error) {
    log.error("profile.save_failed", error, { userId: user.id, code: error.code });
    return { error: "errors.generic" };
  }

  revalidatePath("/account/profile");
  return { success: "common.saved" };
}
