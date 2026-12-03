import type { Metadata } from "next";

import { saveDoctorProfile } from "@/app/actions/profile";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { PageHeader } from "@/components/page-header";
import { requireUser } from "@/lib/auth";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("profile.title") };

export default async function DoctorProfilePage() {
  const { supabase, user } = await requireUser();
  const { data: profile } = await supabase
    .from("doctor_profiles")
    .select("full_name, specialty, prc_no, ptr_no, s2_no, signature_path")
    .eq("user_id", user.id)
    .maybeSingle();

  // Private bucket: the image is only reachable through a short-lived signed URL.
  const signatureUrl = profile?.signature_path
    ? (
        await supabase.storage
          .from("signatures")
          .createSignedUrl(profile.signature_path, 60)
      ).data?.signedUrl
    : undefined;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("profile.title")} />
      <p className="text-muted-foreground">{t("profile.intro")}</p>
      <ActionForm action={saveDoctorProfile} submitLabel="common.save">
        <Field
          name="fullName"
          label={t("profile.fullName")}
          hint={t("profile.fullNameHint")}
          defaultValue={profile?.full_name ?? ""}
          required
          maxLength={160}
        />
        <Field
          name="specialty"
          label={t("profile.specialty")}
          defaultValue={profile?.specialty ?? ""}
          maxLength={120}
        />
        <Field
          name="prcNo"
          label={t("profile.prcNo")}
          defaultValue={profile?.prc_no ?? ""}
          maxLength={40}
        />
        <Field
          name="ptrNo"
          label={t("profile.ptrNo")}
          defaultValue={profile?.ptr_no ?? ""}
          maxLength={40}
        />
        <Field
          name="s2No"
          label={t("profile.s2No")}
          defaultValue={profile?.s2_no ?? ""}
          maxLength={40}
        />
        {signatureUrl ? (
          <div className="flex flex-col gap-1.5">
            <p className="text-sm font-medium">{t("profile.currentSignature")}</p>
            {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL */}
            <img
              src={signatureUrl}
              alt={t("profile.signatureAlt")}
              className="max-h-24 w-fit rounded-md border bg-white p-2"
            />
          </div>
        ) : null}
        <Field
          name="signature"
          label={t("profile.signature")}
          hint={t("profile.signatureHint")}
          type="file"
          accept="image/png,image/jpeg"
        />
      </ActionForm>
    </div>
  );
}
