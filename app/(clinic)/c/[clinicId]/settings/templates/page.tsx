import type { Metadata } from "next";

import { saveTemplate } from "@/app/actions/visits";
import { ActionForm } from "@/components/action-form";
import { TextAreaField } from "@/components/field";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireClinic } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { can } from "@/lib/roles";
import { VISIT_TYPES } from "@/lib/validation/appointment";
import { resolveTemplate } from "@/lib/visit-templates";

export const metadata: Metadata = { title: t("templates.title") };

export default async function TemplatesPage({
  params,
}: PageProps<"/c/[clinicId]/settings/templates">) {
  const { clinicId } = await params;
  const { supabase, member } = await requireClinic(clinicId);
  const canEdit = can.writeClinicalNotes(member.roles);

  const { data: rows } = await supabase
    .from("visit_templates")
    .select("visit_type, sections")
    .eq("clinic_id", clinicId);
  const own = new Map((rows ?? []).map((row) => [row.visit_type, row.sections]));

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <PageHeader title={t("templates.title")} />
      <p className="text-muted-foreground">
        {t("templates.intro")} {canEdit ? "" : t("templates.readOnly")}
      </p>
      {VISIT_TYPES.map((type) => {
        const sections = resolveTemplate(type, own.get(type));
        return (
          <Card key={type}>
            <CardHeader>
              <CardTitle>
                <h2>{t(`visitTypes.${type}`)}</h2>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {canEdit ? (
                <ActionForm action={saveTemplate} submitLabel="common.save">
                  <input type="hidden" name="clinicId" value={clinicId} />
                  <input type="hidden" name="visitType" value={type} />
                  <TextAreaField
                    name="headings"
                    label={`${t("templates.headings")}: ${t(`visitTypes.${type}`)}`}
                    hint={t("templates.headingsHint")}
                    required
                    rows={Math.max(4, sections.length + 1)}
                    defaultValue={sections.map((section) => section.label).join("\n")}
                  />
                </ActionForm>
              ) : (
                <ul className="list-inside list-disc">
                  {sections.map((section) => (
                    <li key={section.key}>{section.label}</li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
