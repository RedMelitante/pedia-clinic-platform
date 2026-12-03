import type { Metadata } from "next";

import { saveReminderRule } from "@/app/actions/billing";
import { ActionForm } from "@/components/action-form";
import { CheckField, Field, TextAreaField } from "@/components/field";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireClinic } from "@/lib/auth";
import { loadSchedules } from "@/lib/clinical/immunization-data";
import { t } from "@/lib/i18n";
import {
  DEFAULT_DAYS_OFFSET,
  DEFAULT_REMINDER_TEMPLATES,
  MAX_SMS_LENGTH,
  REMINDER_KINDS,
  REMINDER_PLACEHOLDERS,
} from "@/lib/reminders/plan";
import { can } from "@/lib/roles";

export const metadata: Metadata = { title: t("reminders.title") };

export default async function ReminderSettingsPage({
  params,
}: PageProps<"/c/[clinicId]/settings/reminders">) {
  const { clinicId } = await params;
  const { supabase, member } = await requireClinic(clinicId);
  const canEdit = can.manageClinic(member.roles);

  const [{ data: rows }, scheduleData] = await Promise.all([
    supabase
      .from("reminder_rules")
      .select("kind, enabled, days_offset, template_text")
      .eq("clinic_id", clinicId),
    loadSchedules(),
  ]);
  const saved = new Map((rows ?? []).map((row) => [row.kind, row]));

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <PageHeader title={t("reminders.title")} />
      <p className="text-muted-foreground">
        {t("reminders.intro")} {canEdit ? "" : t("reminders.readOnly")}
      </p>
      <p role="note" className="rounded-md border border-dashed p-3 text-sm">
        {t("reminders.notConnected")}
      </p>
      {scheduleData.schedules.length === 0 ? (
        <p
          role="note"
          className="rounded-md border border-dashed p-3 text-sm"
          data-testid="vaccine-reminders-blocked"
        >
          {t("reminders.vaccineBlocked")}
        </p>
      ) : null}

      {REMINDER_KINDS.map((kind) => {
        const rule = saved.get(kind);
        const enabled = rule?.enabled ?? false;
        const days = rule?.days_offset ?? DEFAULT_DAYS_OFFSET[kind];
        const wording = rule?.template_text ?? DEFAULT_REMINDER_TEMPLATES[kind];
        return (
          <Card key={kind} data-testid={`reminder-${kind}`}>
            <CardHeader>
              <CardTitle>
                <h2>
                  {t(`reminders.kinds.${kind}`)} ·{" "}
                  <span className="font-normal text-muted-foreground">
                    {enabled ? t("reminders.on") : t("reminders.off")}
                  </span>
                </h2>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {canEdit ? (
                <ActionForm action={saveReminderRule} submitLabel="common.save">
                  <input type="hidden" name="clinicId" value={clinicId} />
                  <input type="hidden" name="kind" value={kind} />
                  <CheckField
                    name="enabled"
                    label={`${t("reminders.enabled")}: ${t(`reminders.kinds.${kind}`)}`}
                    defaultChecked={enabled}
                  />
                  <Field
                    id={`days-${kind}`}
                    name="daysOffset"
                    label={t(`reminders.daysOffset.${kind}`)}
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={60}
                    defaultValue={days}
                    required
                  />
                  <TextAreaField
                    id={`wording-${kind}`}
                    name="templateText"
                    label={`${t("reminders.wording")}: ${t(`reminders.kinds.${kind}`)}`}
                    hint={t("reminders.wordingHint", {
                      list: REMINDER_PLACEHOLDERS.map((name) => `{${name}}`).join(", "),
                    })}
                    rows={4}
                    maxLength={MAX_SMS_LENGTH}
                    defaultValue={wording}
                    required
                  />
                </ActionForm>
              ) : (
                <p className="text-sm whitespace-pre-wrap">{wording}</p>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
