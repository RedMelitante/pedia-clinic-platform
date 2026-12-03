import type { Metadata } from "next";

import { importPatients } from "@/app/actions/import";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { PageHeader } from "@/components/page-header";
import { requireClinic } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { IMPORT_COLUMNS } from "@/lib/import/patients-csv";
import { can } from "@/lib/roles";

export const metadata: Metadata = { title: t("import.title") };

export default async function ImportPatientsPage({
  params,
}: PageProps<"/c/[clinicId]/settings/import">) {
  const { clinicId } = await params;
  const { member } = await requireClinic(clinicId);
  const canImport = can.recordVitals(member.roles);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <PageHeader title={t("import.title")} />
      <p>{t("import.intro")}</p>
      <p className="text-sm">
        {t("import.columns", { list: IMPORT_COLUMNS.join(", ") })}
      </p>
      <p className="text-sm text-muted-foreground">{t("import.rules")}</p>
      <p role="note" className="rounded-md border border-dashed p-3 text-sm">
        {t("import.consentNote")}
      </p>
      {canImport ? (
        <ActionForm action={importPatients} submitLabel="import.submit">
          <input type="hidden" name="clinicId" value={clinicId} />
          <Field
            name="file"
            label={t("import.file")}
            type="file"
            accept=".csv,text/csv"
            required
          />
        </ActionForm>
      ) : (
        <p className="text-muted-foreground">{t("import.readOnly")}</p>
      )}
    </div>
  );
}
