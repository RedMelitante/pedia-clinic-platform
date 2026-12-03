import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { issueCertificate } from "@/app/actions/documents";
import { ActionForm } from "@/components/action-form";
import { TextAreaField } from "@/components/field";
import { PageHeader } from "@/components/page-header";
import { PatientSummary } from "@/components/patient-summary";
import { Button } from "@/components/ui/button";
import { requireClinic } from "@/lib/auth";
import {
  CERTIFICATE_TYPES,
  DEFAULT_CERTIFICATES,
  fillTemplate,
  type CertificateType,
} from "@/lib/certificates";
import { t } from "@/lib/i18n";
import { ageToday, fullName } from "@/lib/patients";
import { loadDoctorHeader } from "@/lib/queries";
import { can } from "@/lib/roles";
import { formatManilaDate } from "@/lib/time";
import { uuidSchema } from "@/lib/validation/common";

export const metadata: Metadata = { title: t("documents.newCertificate") };

export default async function NewCertificatePage({
  params,
  searchParams,
}: PageProps<"/c/[clinicId]/patients/[patientId]/documents/new">) {
  const { clinicId, patientId } = await params;
  if (!uuidSchema.safeParse(patientId).success) notFound();
  const rawType = (await searchParams).type;
  const type: CertificateType =
    CERTIFICATE_TYPES.find((candidate) => candidate === rawType) ?? "med_cert";
  const { supabase, user, clinic, member } = await requireClinic(clinicId);
  if (!can.writeClinicalNotes(member.roles)) notFound();

  const [{ data: patient }, { data: template }, { data: lastVisit }, header] =
    await Promise.all([
      supabase
        .from("patients")
        .select("id, first_name, middle_name, last_name, sex, dob, blood_type, allergies")
        .eq("id", patientId)
        .eq("clinic_id", clinicId)
        .is("deleted_at", null)
        .maybeSingle(),
      supabase
        .from("document_templates")
        .select("body")
        .eq("clinic_id", clinicId)
        .eq("type", type)
        .maybeSingle(),
      supabase
        .from("visits")
        .select("id")
        .eq("clinic_id", clinicId)
        .eq("patient_id", patientId)
        .is("deleted_at", null)
        .order("started_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      loadDoctorHeader(supabase, user.id, user.id),
    ]);
  if (!patient) notFound();

  // The doctor's own wording from the latest visit; nothing is suggested by the app.
  const { data: diagnoses } = lastVisit
    ? await supabase
        .from("diagnoses")
        .select("description, is_primary")
        .eq("visit_id", lastVisit.id)
        .is("deleted_at", null)
        .order("is_primary", { ascending: false })
        .order("created_at")
    : { data: [] };

  const body = fillTemplate(template?.body ?? DEFAULT_CERTIFICATES[type], {
    patient_name: fullName(patient),
    age: ageToday(patient.dob),
    sex: t(`sex.${patient.sex}`).toLowerCase(),
    date_of_birth: formatManilaDate(patient.dob),
    date: formatManilaDate(new Date().toISOString()),
    diagnosis: (diagnoses ?? []).map((row) => row.description).join("; "),
    clinic_name: clinic.name,
    doctor_name: header?.doctor.fullName ?? "",
  });
  const allergies = Array.isArray(patient.allergies)
    ? patient.allergies.filter((item): item is string => typeof item === "string")
    : [];

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <PageHeader title={t(`documents.types.${type}`)} />
      <PatientSummary patient={patient} allergies={allergies} />
      {header?.doctor.prcNo ? null : (
        <p role="note" className="rounded-md border border-dashed p-3 text-sm">
          {t("errors.prcMissing")}{" "}
          <Link
            href="/account/profile"
            className="inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline"
          >
            {t("nav.doctorProfile")}
          </Link>
        </p>
      )}
      <ActionForm action={issueCertificate} submitLabel="documents.issue">
        <input type="hidden" name="clinicId" value={clinicId} />
        <input type="hidden" name="patientId" value={patientId} />
        <input type="hidden" name="type" value={type} />
        <TextAreaField
          name="body"
          label={t("documents.wording")}
          hint={t("documents.wordingHint")}
          required
          rows={14}
          maxLength={10_000}
          defaultValue={body}
        />
      </ActionForm>
      <div>
        <Button asChild variant="outline">
          <Link href={`/c/${clinicId}/patients/${patientId}`}>
            {t("visits.backToPatient")}
          </Link>
        </Button>
      </div>
    </div>
  );
}
