import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { bookAppointments } from "@/app/actions/appointments";
import { ActionForm } from "@/components/action-form";
import { CheckField, Field, SelectField, TextAreaField } from "@/components/field";
import { PageHeader } from "@/components/page-header";
import { PatientPicker } from "@/components/patient-picker";
import { requireClinic } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { ageToday, listName } from "@/lib/patients";
import { listDoctors, listSiblings } from "@/lib/queries";
import { isIsoDate, manilaIsoDate } from "@/lib/time";
import { DEFAULT_DURATION, DURATIONS, VISIT_TYPES } from "@/lib/validation/appointment";
import { uuidSchema } from "@/lib/validation/common";

export const metadata: Metadata = { title: t("appointments.bookTitle") };

export default async function BookAppointmentPage({
  params,
  searchParams,
}: PageProps<"/c/[clinicId]/appointments/new">) {
  const { clinicId } = await params;
  const query = await searchParams;
  const { supabase, user } = await requireClinic(clinicId);
  const patientId = typeof query.patientId === "string" ? query.patientId : undefined;
  const today = manilaIsoDate(new Date());
  const date =
    typeof query.date === "string" && isIsoDate(query.date) ? query.date : today;

  if (!patientId) {
    const q = (typeof query.q === "string" ? query.q : "").slice(0, 100);
    const { data: patients } = await supabase.rpc("search_patients", {
      p_clinic_id: clinicId,
      p_query: q,
      p_limit: 30,
    });
    return (
      <div className="mx-auto flex max-w-3xl flex-col gap-6">
        <PageHeader title={t("appointments.bookTitle")} />
        <h2 className="text-lg font-semibold">{t("appointments.choosePatient")}</h2>
        <PatientPicker
          query={q}
          patients={patients ?? []}
          hrefFor={(id) => `/c/${clinicId}/appointments/new?patientId=${id}&date=${date}`}
        />
      </div>
    );
  }

  if (!uuidSchema.safeParse(patientId).success) notFound();
  const [{ data: patient }, doctors, siblings] = await Promise.all([
    supabase
      .from("patients")
      .select("id, first_name, middle_name, last_name, dob")
      .eq("id", patientId)
      .eq("clinic_id", clinicId)
      .is("deleted_at", null)
      .maybeSingle(),
    listDoctors(supabase, clinicId),
    listSiblings(supabase, patientId),
  ]);
  if (!patient) notFound();
  const defaultDoctor =
    doctors.find((doctor) => doctor.userId === user.id) ??
    (doctors.length === 1 ? doctors[0] : undefined);

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-6">
      <PageHeader title={t("appointments.bookTitle")} />
      <ActionForm action={bookAppointments} submitLabel="appointments.book">
        <input type="hidden" name="clinicId" value={clinicId} />
        <fieldset className="flex flex-col gap-1">
          <legend className="text-sm font-medium">{t("appointments.children")}</legend>
          <CheckField
            name="patientIds"
            value={patient.id}
            label={`${listName(patient)} · ${ageToday(patient.dob)}`}
            defaultChecked
          />
          {siblings.map((sibling) => (
            <CheckField
              key={sibling.id}
              name="patientIds"
              value={sibling.id}
              label={`${listName(sibling)} · ${ageToday(sibling.dob)}`}
            />
          ))}
          {siblings.length > 0 ? (
            <p className="text-sm text-muted-foreground">
              {t("appointments.siblingsHint")}
            </p>
          ) : null}
        </fieldset>
        <SelectField
          name="doctorId"
          label={t("appointments.doctor")}
          required
          defaultValue={defaultDoctor?.userId ?? ""}
        >
          <option value="" disabled>
            —
          </option>
          {doctors.map((doctor) => (
            <option key={doctor.userId} value={doctor.userId}>
              {doctor.name}
            </option>
          ))}
        </SelectField>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            name="date"
            label={t("appointments.date")}
            type="date"
            required
            min={today}
            defaultValue={date}
          />
          <Field
            name="time"
            label={t("appointments.time")}
            type="time"
            required
            step={300}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            name="durationMinutes"
            label={t("appointments.duration")}
            required
            defaultValue={DEFAULT_DURATION}
          >
            {DURATIONS.map((minutes) => (
              <option key={minutes} value={minutes}>
                {t("appointments.minutes", { count: minutes })}
              </option>
            ))}
          </SelectField>
          <SelectField
            name="visitType"
            label={t("appointments.visitType")}
            required
            defaultValue="well_child"
          >
            {VISIT_TYPES.map((type) => (
              <option key={type} value={type}>
                {t(`visitTypes.${type}`)}
              </option>
            ))}
          </SelectField>
        </div>
        <TextAreaField
          name="notes"
          label={t("appointments.notes")}
          hint={t("appointments.notesHint")}
          maxLength={500}
        />
      </ActionForm>
    </div>
  );
}
