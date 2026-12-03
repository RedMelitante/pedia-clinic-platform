import type { Metadata } from "next";

import { acceptInvite } from "@/app/actions/clinics";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { PageHeader } from "@/components/page-header";
import { requireUser } from "@/lib/auth";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("invite.title") };

export default async function InvitePage({ params }: PageProps<"/invite/[token]">) {
  const { token } = await params;
  const { supabase } = await requireUser();

  const valid = /^[0-9a-f]{64}$/.test(token);
  const { data } = valid
    ? await supabase.rpc("get_invite", { p_token: token })
    : { data: null };
  const invite = data?.[0];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("invite.title")} />
      {!invite ? (
        <p role="alert">{t("errors.inviteInvalid")}</p>
      ) : !invite.email_matches ? (
        <p role="alert">{t("errors.inviteWrongEmail")}</p>
      ) : (
        <>
          <p>
            {t("invite.body", {
              clinic: invite.clinic_name,
              roles: invite.roles.map((role) => t(`roles.${role}`)).join(", "),
            })}
          </p>
          <ActionForm action={acceptInvite} submitLabel="invite.accept">
            <input type="hidden" name="token" value={token} />
            <Field
              name="displayName"
              label={t("invite.yourName")}
              hint={t("clinics.yourNameHint")}
              autoComplete="name"
              required
              maxLength={120}
            />
          </ActionForm>
        </>
      )}
    </div>
  );
}
