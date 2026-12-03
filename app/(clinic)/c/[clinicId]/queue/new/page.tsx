import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { addToQueue } from "@/app/actions/appointments";
import { ActionForm } from "@/components/action-form";
import { SelectField } from "@/components/field";
import { PageHeader } from "@/components/page-header";
import { PatientPicker } from "@/components/patient-picker";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireClinic } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { ageToday, listName } from "@/lib/patients";
import { listDoctors } from "@/lib/queries";
import { VISIT_TYPES } from "@/lib/validation/appointment";
import { uuidSchema } from "@/lib/validation/common";

export const metadata: Metadata = { title: t("queue.walkInTitle") };

export default async function AddToQueuePage({
  params,
  searchParams,
}: PageProps<"/c/[clinicId]/queue/new">) {
  const { clinicId } = await params;
  const query = await searchParams;
  const { supabase } = await requireClinic(clinicId);
  const patientId = typeof query.patientId === "string" ? query.patientId : undefined;

  if (!patientId) {
    const q = (typeof query.q === "string" ? query.q : "").slice(0, 100);
    const { data: patients } = await supabase.rpc("search_patients", {
      p_clinic_id: clinicId,
      p_query: q,
      p_limit: 30,
    });
    return (
      <div className="mx-auto flex max-w-3xl flex-col gap-6">
        <PageHeader title={t("queue.walkInTitle")} />
        <PatientPicker
          query={q}
          patients={patients ?? []}
          hrefFor={(id) => `/c/${clinicId}/queue/new?patientId=${id}`}
        />
      </div>
    );
  }

  if (!uuidSchema.safeParse(patientId).success) notFound();
  const [{ data: patient }, doctors] = await Promise.all([
    supabase
      .from("patients")
      .select("id, first_name, middle_name, last_name, dob")
      .eq("id", patientId)
      .eq("clinic_id", clinicId)
      .is("deleted_at", null)
      .maybeSingle(),
    listDoctors(supabase, clinicId),
  ]);
  if (!patient) notFound();

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-6">
      <PageHeader title={t("queue.walkInTitle")} />
      <Card>
        <CardHeader>
          <CardTitle>
            <h2>
              {listName(patient)} · {ageToday(patient.dob)}
            </h2>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ActionForm action={addToQueue} submitLabel="queue.add">
            <input type="hidden" name="clinicId" value={clinicId} />
            <input type="hidden" name="patientId" value={patient.id} />
            <SelectField
              name="visitType"
              label={t("appointments.visitType")}
              required
              defaultValue="sick"
            >
              {VISIT_TYPES.map((type) => (
                <option key={type} value={type}>
                  {t(`visitTypes.${type}`)}
                </option>
              ))}
            </SelectField>
            <SelectField name="doctorId" label={t("appointments.doctor")} defaultValue="">
              <option value="">{t("appointments.anyDoctor")}</option>
              {doctors.map((doctor) => (
                <option key={doctor.userId} value={doctor.userId}>
                  {doctor.name}
                </option>
              ))}
            </SelectField>
          </ActionForm>
        </CardContent>
      </Card>
    </div>
  );
}
