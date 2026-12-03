import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { updatePatient } from "@/app/actions/patients";
import { ActionForm } from "@/components/action-form";
import { PageHeader } from "@/components/page-header";
import { PatientFields } from "@/components/patient-fields";
import { requireClinic } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { manilaIsoDate } from "@/lib/time";
import { uuidSchema } from "@/lib/validation/common";

export const metadata: Metadata = { title: t("patients.editTitle") };

export default async function EditPatientPage({
  params,
}: PageProps<"/c/[clinicId]/patients/[patientId]/edit">) {
  const { clinicId, patientId } = await params;
  if (!uuidSchema.safeParse(patientId).success) notFound();
  const { supabase, member } = await requireClinic(clinicId);
  if (!member.roles.includes("doctor") && !member.roles.includes("secretary")) notFound();

  const { data: patient } = await supabase
    .from("patients")
    .select(
      "first_name, middle_name, last_name, sex, dob, birth_weight_g, birth_length_cm, gestational_age_weeks, gestational_age_days, blood_type, allergies, notes",
    )
    .eq("id", patientId)
    .eq("clinic_id", clinicId)
    .is("deleted_at", null)
    .maybeSingle();
  if (!patient) notFound();

  const allergies = Array.isArray(patient.allergies)
    ? patient.allergies.filter((item): item is string => typeof item === "string")
    : [];

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <PageHeader title={t("patients.editTitle")} />
      <ActionForm
        action={updatePatient}
        submitLabel="patients.save"
        className="flex flex-col gap-8"
      >
        <input type="hidden" name="clinicId" value={clinicId} />
        <input type="hidden" name="patientId" value={patientId} />
        <PatientFields
          defaults={{ ...patient, allergies }}
          maxDob={manilaIsoDate(new Date())}
        />
      </ActionForm>
    </div>
  );
}
