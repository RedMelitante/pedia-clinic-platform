import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { registerPatient } from "@/app/actions/patients";
import { ActionForm } from "@/components/action-form";
import { GuardianFields } from "@/components/guardian-fields";
import { PageHeader } from "@/components/page-header";
import { PatientFields } from "@/components/patient-fields";
import { requireClinic } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { manilaIsoDate } from "@/lib/time";

export const metadata: Metadata = { title: t("patients.registerTitle") };

export default async function NewPatientPage({
  params,
}: PageProps<"/c/[clinicId]/patients/new">) {
  const { clinicId } = await params;
  const { member } = await requireClinic(clinicId);
  if (!member.roles.includes("doctor") && !member.roles.includes("secretary")) notFound();

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <PageHeader title={t("patients.registerTitle")} />
      <ActionForm
        action={registerPatient}
        submitLabel="patients.save"
        className="flex flex-col gap-8"
      >
        <input type="hidden" name="clinicId" value={clinicId} />
        <fieldset className="flex flex-col gap-4">
          <legend className="mb-2 text-base font-semibold">
            {t("patients.guardianSection")}
          </legend>
          <GuardianFields clinicId={clinicId} />
        </fieldset>
        <PatientFields maxDob={manilaIsoDate(new Date())} />
      </ActionForm>
    </div>
  );
}
