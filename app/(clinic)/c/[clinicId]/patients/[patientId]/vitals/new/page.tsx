import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PatientSummary } from "@/components/patient-summary";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { VitalsForm } from "@/components/vitals-form";
import { requireClinic } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { can } from "@/lib/roles";
import { uuidSchema } from "@/lib/validation/common";

export const metadata: Metadata = { title: t("vitals.recordTitle") };

export default async function RecordVitalsPage({
  params,
}: PageProps<"/c/[clinicId]/patients/[patientId]/vitals/new">) {
  const { clinicId, patientId } = await params;
  if (!uuidSchema.safeParse(patientId).success) notFound();
  const { supabase, member } = await requireClinic(clinicId);
  if (!can.recordVitals(member.roles)) notFound();

  const { data: patient } = await supabase
    .from("patients")
    .select("id, first_name, middle_name, last_name, sex, dob, blood_type, allergies")
    .eq("id", patientId)
    .eq("clinic_id", clinicId)
    .is("deleted_at", null)
    .maybeSingle();
  if (!patient) notFound();
  const allergies = Array.isArray(patient.allergies)
    ? patient.allergies.filter((item): item is string => typeof item === "string")
    : [];

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <PatientSummary patient={patient} allergies={allergies} />
      <Card>
        <CardHeader>
          <CardTitle>
            <h2>{t("vitals.recordTitle")}</h2>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <VitalsForm
            clinicId={clinicId}
            patientId={patientId}
            returnTo={`/c/${clinicId}/patients/${patientId}`}
          />
        </CardContent>
      </Card>
    </div>
  );
}
