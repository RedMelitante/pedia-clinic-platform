import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { removeDocument, uploadAttachment } from "@/app/actions/documents";
import { addGuardian, updateConsent } from "@/app/actions/patients";
import { createPrescription } from "@/app/actions/prescriptions";
import { startVisit } from "@/app/actions/visits";
import { ActionForm } from "@/components/action-form";
import { CheckField, Field, SelectField } from "@/components/field";
import { GuardianFields } from "@/components/guardian-fields";
import { PatientSummary } from "@/components/patient-summary";
import { VitalsList } from "@/components/vitals-list";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { recordAudit } from "@/lib/audit";
import { summarize } from "@/lib/billing";
import { CERTIFICATE_TYPES } from "@/lib/certificates";
import { requireClinic } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { formatPesos } from "@/lib/money";
import { ageToday, fullName } from "@/lib/patients";
import { formatPhMobile } from "@/lib/phone";
import { forecast } from "@/lib/clinical/immunization";
import { loadSchedules } from "@/lib/clinical/immunization-data";
import { can } from "@/lib/roles";
import { formatManilaDate, manilaIsoDate } from "@/lib/time";
import { VISIT_TYPES } from "@/lib/validation/appointment";
import { uuidSchema } from "@/lib/validation/common";
import { VITALS_COLUMNS } from "@/lib/vitals";

export const metadata: Metadata = { title: t("patients.title") };

export default async function PatientPage({
  params,
}: PageProps<"/c/[clinicId]/patients/[patientId]">) {
  const { clinicId, patientId } = await params;
  if (!uuidSchema.safeParse(patientId).success) notFound();
  const { supabase, member } = await requireClinic(clinicId);
  const canEdit = member.roles.includes("doctor") || member.roles.includes("secretary");

  const { data: patient } = await supabase
    .from("patients")
    .select(
      "id, first_name, middle_name, last_name, sex, dob, birth_weight_g, birth_length_cm, gestational_age_weeks, gestational_age_days, blood_type, allergies, notes",
    )
    .eq("id", patientId)
    .eq("clinic_id", clinicId)
    .is("deleted_at", null)
    .maybeSingle();
  if (!patient) notFound();

  // Opening a chart is audited (CLAUDE.md rule 3).
  await recordAudit(supabase, {
    clinicId,
    action: "view",
    entity: "patients",
    entityId: patientId,
  });

  const { data: links } = await supabase
    .from("patient_guardians")
    .select(
      "relationship, is_primary, guardians(id, full_name, mobile, email, reminder_consent, consent_recorded_at)",
    )
    .eq("patient_id", patientId)
    .is("deleted_at", null)
    .order("is_primary", { ascending: false })
    .order("created_at");
  const guardians = (links ?? []).flatMap((link) =>
    link.guardians
      ? [
          {
            ...link.guardians,
            relationship: link.relationship,
            isPrimary: link.is_primary,
          },
        ]
      : [],
  );

  const guardianIds = guardians.map((guardian) => guardian.id);
  const { data: siblingLinks } =
    guardianIds.length > 0
      ? await supabase
          .from("patient_guardians")
          .select("patients(id, first_name, middle_name, last_name, dob, deleted_at)")
          .in("guardian_id", guardianIds)
          .neq("patient_id", patientId)
          .is("deleted_at", null)
      : { data: [] };
  const siblings = [
    ...new Map(
      (siblingLinks ?? [])
        .flatMap((link) =>
          link.patients && !link.patients.deleted_at ? [link.patients] : [],
        )
        .map((sibling) => [sibling.id, sibling]),
    ).values(),
  ];

  const [{ data: visits }, { data: vitals }] = await Promise.all([
    supabase
      .from("visits")
      .select("id, visit_type, status, started_at")
      .eq("clinic_id", clinicId)
      .eq("patient_id", patientId)
      .is("deleted_at", null)
      .order("started_at", { ascending: false })
      .limit(20),
    supabase
      .from("vitals")
      .select(VITALS_COLUMNS)
      .eq("clinic_id", clinicId)
      .eq("patient_id", patientId)
      .is("deleted_at", null)
      .order("measured_at", { ascending: false })
      .limit(5),
  ]);
  const [{ data: doses }, scheduleData] = await Promise.all([
    supabase
      .from("immunizations")
      .select("id, vaccine_code, given_on, verified_at")
      .eq("clinic_id", clinicId)
      .eq("patient_id", patientId)
      .is("deleted_at", null),
    loadSchedules(),
  ]);
  const [{ data: prescriptions }, { data: documents }] = await Promise.all([
    supabase
      .from("prescriptions")
      .select("id, status, created_at, prescription_items(id, deleted_at)")
      .eq("clinic_id", clinicId)
      .eq("patient_id", patientId)
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(20),
    supabase
      .from("documents")
      .select("id, type, title, issued_at")
      .eq("clinic_id", clinicId)
      .eq("patient_id", patientId)
      .is("deleted_at", null)
      .order("issued_at", { ascending: false })
      .limit(30),
  ]);
  const [{ data: charges }, { data: payments }, { data: messages }] = await Promise.all([
    supabase
      .from("charges")
      .select("amount_centavos, deleted_at")
      .eq("clinic_id", clinicId)
      .eq("patient_id", patientId)
      .limit(1000),
    supabase
      .from("payments")
      .select("amount_centavos, method, deleted_at")
      .eq("clinic_id", clinicId)
      .eq("patient_id", patientId)
      .limit(1000),
    supabase
      .from("message_log")
      .select("id, kind, status, to_number, created_at")
      .eq("clinic_id", clinicId)
      .eq("patient_id", patientId)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);
  const bill = summarize(charges ?? [], payments ?? []);
  const doseForecast = forecast(
    patient,
    (doses ?? []).map((dose) => ({
      id: dose.id,
      vaccineCode: dose.vaccine_code,
      givenOn: dose.given_on,
      verified: dose.verified_at !== null,
    })),
    scheduleData.schedules,
    manilaIsoDate(new Date()),
  );
  const unverifiedDoses = (doses ?? []).filter(
    (dose) => dose.verified_at === null,
  ).length;
  const isDoctor = can.writeClinicalNotes(member.roles);
  const canVitals = can.recordVitals(member.roles);
  const openVisit = (visits ?? []).find((visit) => visit.status === "open");

  const allergies = Array.isArray(patient.allergies)
    ? patient.allergies.filter((item): item is string => typeof item === "string")
    : [];
  const hasBirthDetails =
    patient.birth_weight_g !== null ||
    patient.birth_length_cm !== null ||
    patient.gestational_age_weeks !== null;

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <PatientSummary patient={patient} allergies={allergies} />

      <div className="flex flex-wrap gap-2">
        <Button asChild>
          <Link href={`/c/${clinicId}/queue/new?patientId=${patientId}`}>
            {t("queue.addPatient")}
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link href={`/c/${clinicId}/appointments/new?patientId=${patientId}`}>
            {t("appointments.book")}
          </Link>
        </Button>
        {canEdit ? (
          <Button asChild variant="outline">
            <Link href={`/c/${clinicId}/patients/${patientId}/edit`}>
              {t("patients.edit")}
            </Link>
          </Button>
        ) : null}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>{t("visits.title")}</h2>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {(visits ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("visits.none")}</p>
            ) : (
              <ul className="flex flex-col divide-y" data-testid="visit-list">
                {(visits ?? []).map((visit) => (
                  <li key={visit.id}>
                    <Link
                      href={`/c/${clinicId}/patients/${patientId}/visits/${visit.id}`}
                      className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 py-2 font-medium text-primary underline-offset-4 hover:underline"
                    >
                      <span>
                        {formatManilaDate(visit.started_at)} ·{" "}
                        {t(`visitTypes.${visit.visit_type}`)}
                      </span>
                      <span className="text-sm font-normal text-muted-foreground">
                        {visit.status === "open" ? t("visits.open") : t("visits.locked")}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {isDoctor && !openVisit ? (
              <ActionForm action={startVisit} submitLabel="visits.start">
                <input type="hidden" name="clinicId" value={clinicId} />
                <input type="hidden" name="patientId" value={patientId} />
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
              </ActionForm>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              <h2>{t("vitals.title")}</h2>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <VitalsList clinicId={clinicId} rows={vitals ?? []} />
            <div className="flex flex-wrap gap-2">
              {canVitals ? (
                <Button asChild variant="outline">
                  <Link href={`/c/${clinicId}/patients/${patientId}/vitals/new`}>
                    {t("vitals.record")}
                  </Link>
                </Button>
              ) : null}
              <Button asChild variant="outline">
                <Link href={`/c/${clinicId}/patients/${patientId}/growth`}>
                  {t("growth.link")}
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card data-testid="immunization-summary">
        <CardHeader>
          <CardTitle>
            <h2>{t("immunizations.title")}</h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="flex flex-col gap-1">
            <p>
              {t("immunizations.summaryCount", { count: (doses ?? []).length })}
              {unverifiedDoses > 0 ? (
                <span className="font-semibold text-destructive">
                  {" "}
                  · {t("immunizations.summaryUnverified", { count: unverifiedDoses })}
                </span>
              ) : null}
            </p>
            {scheduleData.schedules.length > 0 ? (
              <p
                className={
                  doseForecast.overdue.length > 0 ? "font-semibold text-destructive" : ""
                }
              >
                {t("immunizations.summaryDue", {
                  overdue: doseForecast.overdue.length,
                  due: doseForecast.due.length,
                })}
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">
                {t("immunizations.noSchedules")}
              </p>
            )}
          </div>
          <Button asChild variant="outline">
            <Link href={`/c/${clinicId}/patients/${patientId}/immunizations`}>
              {t("immunizations.link")}
            </Link>
          </Button>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card data-testid="prescription-card">
          <CardHeader>
            <CardTitle>
              <h2>{t("prescriptions.title")}</h2>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {(prescriptions ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("prescriptions.none")}</p>
            ) : (
              <ul className="flex flex-col divide-y" data-testid="prescription-list">
                {(prescriptions ?? []).map((rx) => (
                  <li key={rx.id}>
                    <Link
                      href={`/c/${clinicId}/patients/${patientId}/prescriptions/${rx.id}`}
                      className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 py-2 font-medium text-primary underline-offset-4 hover:underline"
                    >
                      <span>
                        {t("prescriptions.listItem", {
                          date: formatManilaDate(rx.created_at),
                          count: rx.prescription_items.filter(
                            (item) => item.deleted_at === null,
                          ).length,
                        })}
                      </span>
                      <span className="text-sm font-normal text-muted-foreground">
                        {t(`prescriptions.status.${rx.status}`)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {isDoctor ? (
              <ActionForm action={createPrescription} submitLabel="prescriptions.new">
                <input type="hidden" name="clinicId" value={clinicId} />
                <input type="hidden" name="patientId" value={patientId} />
              </ActionForm>
            ) : null}
          </CardContent>
        </Card>

        <Card data-testid="document-card">
          <CardHeader>
            <CardTitle>
              <h2>{t("documents.title")}</h2>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {(documents ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("documents.none")}</p>
            ) : (
              <ul className="flex flex-col divide-y" data-testid="document-list">
                {(documents ?? []).map((doc) => (
                  <li
                    key={doc.id}
                    className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2"
                  >
                    <div className="flex flex-col">
                      {doc.type === "attachment" ? (
                        <a
                          href={`/c/${clinicId}/patients/${patientId}/documents/${doc.id}/file`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline"
                        >
                          {doc.title}
                        </a>
                      ) : (
                        <Link
                          href={`/c/${clinicId}/patients/${patientId}/documents/${doc.id}`}
                          className="inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline"
                        >
                          {doc.title}
                        </Link>
                      )}
                      <span className="text-sm text-muted-foreground">
                        {t(`documents.types.${doc.type}`)} ·{" "}
                        {t("documents.issuedOn", {
                          date: formatManilaDate(doc.issued_at),
                        })}
                      </span>
                    </div>
                    {isDoctor ? (
                      <ActionForm
                        action={removeDocument}
                        submitLabel="documents.remove"
                        submitVariant="outline"
                        className="flex flex-col gap-1"
                      >
                        <input type="hidden" name="clinicId" value={clinicId} />
                        <input type="hidden" name="patientId" value={patientId} />
                        <input type="hidden" name="documentId" value={doc.id} />
                      </ActionForm>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
            {isDoctor ? (
              <form
                action={`/c/${clinicId}/patients/${patientId}/documents/new`}
                method="get"
                className="flex flex-wrap items-end gap-2 border-t pt-4"
              >
                <div className="flex min-w-48 flex-1 flex-col gap-1.5">
                  <label htmlFor="certificate-type" className="text-sm font-medium">
                    {t("documents.newCertificate")}
                  </label>
                  <select
                    id="certificate-type"
                    name="type"
                    defaultValue="med_cert"
                    className="h-11 w-full rounded-md border border-input bg-transparent px-3 text-base"
                  >
                    {CERTIFICATE_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {t(`documents.types.${type}`)}
                      </option>
                    ))}
                  </select>
                </div>
                <Button type="submit" variant="outline">
                  {t("documents.start")}
                </Button>
              </form>
            ) : null}
            {canVitals ? (
              <div className="border-t pt-4">
                <h3 className="mb-3 font-medium">{t("documents.upload")}</h3>
                <ActionForm
                  resetOnSuccess
                  action={uploadAttachment}
                  submitLabel="documents.uploadButton"
                  submitVariant="outline"
                >
                  <input type="hidden" name="clinicId" value={clinicId} />
                  <input type="hidden" name="patientId" value={patientId} />
                  <Field
                    name="title"
                    label={t("documents.fileTitle")}
                    hint={t("documents.fileTitleHint")}
                    required
                    maxLength={160}
                  />
                  <Field
                    name="file"
                    label={t("documents.file")}
                    type="file"
                    accept="application/pdf,image/png,image/jpeg"
                    required
                  />
                </ActionForm>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card data-testid="billing-card">
          <CardHeader>
            <CardTitle>
              <h2>{t("billing.title")}</h2>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center justify-between gap-3">
            <p className={bill.balance > 0 ? "font-semibold text-destructive" : ""}>
              {t("billing.summaryLine", {
                charged: formatPesos(bill.charged),
                paid: formatPesos(bill.paid),
                balance: formatPesos(bill.balance),
              })}
            </p>
            <Button asChild variant="outline">
              <Link href={`/c/${clinicId}/patients/${patientId}/billing`}>
                {t("billing.link")}
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card data-testid="message-card">
          <CardHeader>
            <CardTitle>
              <h2>{t("reminders.messagesTitle")}</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {(messages ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("reminders.noMessages")}</p>
            ) : (
              <ul className="flex flex-col divide-y">
                {(messages ?? []).map((message) => (
                  <li key={message.id} className="py-2 text-sm">
                    <p>
                      {t("reminders.messageLine", {
                        date: formatManilaDate(message.created_at),
                        kind: t(`reminders.kinds.${message.kind}`),
                        status: t(`reminders.status.${message.status}`),
                      })}
                    </p>
                    <p className="text-muted-foreground">
                      {t("reminders.toNumber", {
                        number: formatPhMobile(message.to_number),
                      })}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>{t("patients.guardians")}</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col divide-y">
              {guardians.map((guardian) => (
                <li
                  key={guardian.id}
                  className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0"
                >
                  <p className="font-medium">
                    {guardian.full_name}
                    <span className="font-normal text-muted-foreground">
                      {" "}
                      · {guardian.relationship}
                      {guardian.isPrimary ? ` · ${t("patients.primary")}` : ""}
                    </span>
                  </p>
                  {guardian.mobile ? (
                    <a
                      href={`tel:${guardian.mobile}`}
                      aria-label={t("patients.call", { name: guardian.full_name })}
                      className="inline-flex min-h-11 w-fit min-w-11 items-center font-medium text-primary underline-offset-4 hover:underline"
                    >
                      {formatPhMobile(guardian.mobile)}
                    </a>
                  ) : null}
                  {guardian.email ? <p className="text-sm">{guardian.email}</p> : null}
                  <p className="text-sm text-muted-foreground">
                    {guardian.reminder_consent
                      ? t("patients.consentYes")
                      : t("patients.consentNo")}
                    {guardian.consent_recorded_at
                      ? ` (${t("patients.consentRecorded", {
                          date: formatManilaDate(guardian.consent_recorded_at),
                        })})`
                      : ""}
                  </p>
                  {canEdit ? (
                    <ActionForm
                      action={updateConsent}
                      submitLabel={
                        guardian.reminder_consent
                          ? "patients.turnConsentOff"
                          : "patients.turnConsentOn"
                      }
                      submitVariant="outline"
                      className="flex flex-col gap-2"
                    >
                      <input type="hidden" name="clinicId" value={clinicId} />
                      <input type="hidden" name="patientId" value={patientId} />
                      <input type="hidden" name="guardianId" value={guardian.id} />
                      <input
                        type="hidden"
                        name="reminderConsent"
                        value={guardian.reminder_consent ? "false" : "true"}
                      />
                    </ActionForm>
                  ) : null}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>
                <h2>{t("patients.siblings")}</h2>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {siblings.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {t("patients.noSiblings")}
                </p>
              ) : (
                <ul className="flex flex-col gap-1">
                  {siblings.map((sibling) => (
                    <li key={sibling.id}>
                      <Link
                        href={`/c/${clinicId}/patients/${sibling.id}`}
                        className="inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline"
                      >
                        {fullName(sibling)} · {ageToday(sibling.dob)}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          {hasBirthDetails || patient.notes ? (
            <Card>
              <CardHeader>
                <CardTitle>
                  <h2>{t("patients.birthDetails")}</h2>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                  {patient.birth_weight_g !== null ? (
                    <>
                      <dt className="text-muted-foreground">
                        {t("patients.birthWeight")}
                      </dt>
                      <dd>{patient.birth_weight_g}</dd>
                    </>
                  ) : null}
                  {patient.birth_length_cm !== null ? (
                    <>
                      <dt className="text-muted-foreground">
                        {t("patients.birthLength")}
                      </dt>
                      <dd>{patient.birth_length_cm}</dd>
                    </>
                  ) : null}
                  {patient.gestational_age_weeks !== null ? (
                    <>
                      <dt className="text-muted-foreground">{t("patients.gaWeeks")}</dt>
                      <dd>
                        {t("patients.gaValue", {
                          weeks: patient.gestational_age_weeks,
                          days: patient.gestational_age_days ?? 0,
                        })}
                      </dd>
                    </>
                  ) : null}
                  {patient.notes ? (
                    <>
                      <dt className="text-muted-foreground">{t("patients.notes")}</dt>
                      <dd className="whitespace-pre-wrap">{patient.notes}</dd>
                    </>
                  ) : null}
                </dl>
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>

      {canEdit ? (
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>{t("patients.addGuardian")}</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ActionForm resetOnSuccess action={addGuardian} submitLabel="patients.add">
              <input type="hidden" name="clinicId" value={clinicId} />
              <input type="hidden" name="patientId" value={patientId} />
              <GuardianFields clinicId={clinicId} />
              <CheckField name="isPrimary" label={t("patients.makePrimary")} />
            </ActionForm>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
