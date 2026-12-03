"use server";

import { redirect } from "next/navigation";

import { createClient } from "@/lib/db/server";
import { log } from "@/lib/log";
import { signInSchema, signUpSchema, totpCodeSchema } from "@/lib/validation/auth";
import { fieldErrors, safeNextPath, type FormState } from "@/lib/validation/common";

export async function signIn(_state: FormState, formData: FormData): Promise<FormState> {
  const parsed = signInSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    log.warn("auth.sign_in_failed", { code: error.code ?? "unknown" });
    return { error: "errors.signInFailed" };
  }
  redirect(safeNextPath(formData.get("next")));
}

export async function signUp(_state: FormState, formData: FormData): Promise<FormState> {
  const parsed = signUpSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp(parsed.data);
  if (error) {
    log.warn("auth.sign_up_failed", { code: error.code ?? "unknown" });
    return { error: "errors.signUpFailed" };
  }
  // With email confirmation on (staging/production) there is no session yet.
  if (!data.session) return { success: "errors.confirmEmail" };
  redirect(safeNextPath(formData.get("next")));
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/sign-in");
}

export async function verifyTotp(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = totpCodeSchema.safeParse({
    factorId: formData.get("factorId"),
    code: formData.get("code"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.auth.mfa.challengeAndVerify(parsed.data);
  if (error) {
    log.warn("auth.totp_failed", { code: error.code ?? "unknown" });
    return { error: "errors.totpWrong" };
  }
  redirect(safeNextPath(formData.get("next")));
}

export type TotpEnrolment =
  | { status: "idle" }
  | { status: "error" }
  | { status: "ready"; factorId: string; qrCode: string; secret: string };

/** Starts a new authenticator-app enrolment; unfinished earlier attempts are removed. */
export async function startTotpEnrolment(): Promise<TotpEnrolment> {
  const supabase = await createClient();
  const { data: factors } = await supabase.auth.mfa.listFactors();
  for (const factor of factors?.all ?? []) {
    if (factor.status === "unverified")
      await supabase.auth.mfa.unenroll({ factorId: factor.id });
  }
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp" });
  if (error || !data) {
    log.error("auth.totp_enroll_failed", error, { code: error?.code ?? "unknown" });
    return { status: "error" };
  }
  return {
    status: "ready",
    factorId: data.id,
    qrCode: data.totp.qr_code,
    secret: data.totp.secret,
  };
}
