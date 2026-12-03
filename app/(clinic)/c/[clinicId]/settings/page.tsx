import type { Metadata } from "next";
import Link from "next/link";

import {
  inviteStaff,
  revokeInvite,
  updateClinic,
  updateMember,
} from "@/app/actions/clinics";
import { ActionForm } from "@/components/action-form";
import { CheckField, Field } from "@/components/field";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireClinic } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { can } from "@/lib/roles";
import { formatManilaDate } from "@/lib/time";
import { CLINIC_ROLES } from "@/lib/validation/clinic";

export const metadata: Metadata = { title: t("settings.title") };

export default async function SettingsPage({
  params,
}: PageProps<"/c/[clinicId]/settings">) {
  const { clinicId } = await params;
  const { supabase, user, clinic, member } = await requireClinic(clinicId);
  const isOwner = can.manageClinic(member.roles);

  const { data: members } = await supabase
    .from("clinic_members")
    .select("id, user_id, roles, status, display_name")
    .eq("clinic_id", clinicId)
    .order("created_at");

  const { data: invites } = isOwner
    ? await supabase
        .from("clinic_invites")
        .select("id, email, roles, expires_at")
        .eq("clinic_id", clinicId)
        .is("accepted_at", null)
        .is("revoked_at", null)
        .gt("expires_at", new Date().toISOString())
        .order("created_at")
    : { data: [] };

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <PageHeader title={t("settings.title")}>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link href={`/c/${clinicId}/settings/templates`}>{t("templates.link")}</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={`/c/${clinicId}/settings/billing`}>
              {t("billing.pricesLink")}
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={`/c/${clinicId}/settings/reminders`}>{t("reminders.link")}</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={`/c/${clinicId}/settings/import`}>{t("import.link")}</Link>
          </Button>
          {isOwner ? (
            <Button asChild variant="outline">
              <Link href={`/c/${clinicId}/settings/audit`}>{t("audit.link")}</Link>
            </Button>
          ) : null}
        </div>
      </PageHeader>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>{t("settings.clinicTitle")}</h2>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isOwner ? (
            <ActionForm action={updateClinic} submitLabel="common.save">
              <input type="hidden" name="clinicId" value={clinicId} />
              <Field
                name="name"
                label={t("clinics.name")}
                defaultValue={clinic.name}
                required
                maxLength={120}
              />
              <Field
                name="address"
                label={t("clinics.address")}
                defaultValue={clinic.address ?? ""}
                maxLength={300}
              />
              <Field
                name="phone"
                label={t("clinics.phone")}
                type="tel"
                defaultValue={clinic.phone ?? ""}
                maxLength={40}
              />
            </ActionForm>
          ) : (
            <dl className="flex flex-col gap-2 text-sm">
              <div>
                <dt className="text-muted-foreground">{t("clinics.name")}</dt>
                <dd>{clinic.name}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">{t("clinics.address")}</dt>
                <dd>{clinic.address ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">{t("clinics.phone")}</dt>
                <dd>{clinic.phone ?? "—"}</dd>
              </div>
              <p className="mt-2 text-muted-foreground">{t("settings.clinicReadOnly")}</p>
            </dl>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>{t("settings.staffTitle")}</h2>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="flex flex-col divide-y">
            {(members ?? []).map((row) => {
              const isSelf = row.user_id === user.id;
              return (
                <li
                  key={row.id}
                  className="flex flex-col gap-2 py-4 first:pt-0 last:pb-0"
                >
                  <p className="font-medium">
                    {row.display_name}
                    {isSelf ? (
                      <span className="font-normal text-muted-foreground">
                        {" "}
                        ({t("settings.you")})
                      </span>
                    ) : null}
                  </p>
                  {isOwner ? (
                    <ActionForm
                      action={updateMember}
                      submitLabel="settings.updateMember"
                      submitVariant="outline"
                      className="flex flex-col gap-2"
                    >
                      <input type="hidden" name="clinicId" value={clinicId} />
                      <input type="hidden" name="memberId" value={row.id} />
                      <fieldset className="flex flex-wrap gap-x-6">
                        <legend className="sr-only">
                          {t("settings.staffRoles")}: {row.display_name}
                        </legend>
                        {CLINIC_ROLES.map((role) => (
                          <CheckField
                            key={role}
                            name="roles"
                            value={role}
                            label={t(`roles.${role}`)}
                            defaultChecked={row.roles.includes(role)}
                          />
                        ))}
                      </fieldset>
                      <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
                        {t("settings.staffStatus")}
                        <select
                          name="status"
                          defaultValue={row.status === "removed" ? "removed" : "active"}
                          className="h-11 rounded-md border border-input bg-transparent px-3 text-base"
                        >
                          <option value="active">{t("settings.statusActive")}</option>
                          <option value="removed">{t("settings.statusRemoved")}</option>
                        </select>
                      </label>
                    </ActionForm>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      {row.roles.map((role) => t(`roles.${role}`)).join(", ")}
                      {row.status === "removed"
                        ? ` · ${t("settings.statusRemoved")}`
                        : ""}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
          {isOwner ? null : (
            <p className="mt-4 text-sm text-muted-foreground">
              {t("settings.ownersOnly")}
            </p>
          )}
        </CardContent>
      </Card>

      {isOwner ? (
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>{t("settings.inviteTitle")}</h2>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            <ActionForm
              resetOnSuccess
              action={inviteStaff}
              submitLabel="settings.inviteSend"
            >
              <input type="hidden" name="clinicId" value={clinicId} />
              <Field
                name="email"
                label={t("settings.inviteEmail")}
                type="email"
                required
                autoComplete="off"
              />
              <fieldset className="flex flex-wrap gap-x-6">
                <legend className="text-sm font-medium">
                  {t("settings.staffRoles")}
                </legend>
                {CLINIC_ROLES.map((role) => (
                  <CheckField
                    key={role}
                    name="roles"
                    value={role}
                    label={t(`roles.${role}`)}
                    defaultChecked={role === "secretary"}
                  />
                ))}
              </fieldset>
            </ActionForm>

            <div className="flex flex-col gap-2">
              <h3 className="text-sm font-medium">{t("settings.pendingInvites")}</h3>
              {(invites ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {t("settings.noPendingInvites")}
                </p>
              ) : (
                <ul className="flex flex-col divide-y">
                  {(invites ?? []).map((invite) => (
                    <li
                      key={invite.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3"
                    >
                      <div className="min-w-0 text-sm">
                        <p className="truncate font-medium">{invite.email}</p>
                        <p className="text-muted-foreground">
                          {invite.roles.map((role) => t(`roles.${role}`)).join(", ")} ·{" "}
                          {t("settings.expires", {
                            date: formatManilaDate(invite.expires_at),
                          })}
                        </p>
                      </div>
                      <ActionForm
                        action={revokeInvite}
                        submitLabel="settings.revoke"
                        submitVariant="outline"
                        className="flex items-center gap-3"
                      >
                        <input type="hidden" name="clinicId" value={clinicId} />
                        <input type="hidden" name="inviteId" value={invite.id} />
                      </ActionForm>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
