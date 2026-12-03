import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import {
  addAddendum,
  addDiagnosis,
  removeDiagnosis,
  saveVisitNote,
} from "@/app/actions/visits";
import { ActionForm } from "@/components/action-form";
import { CheckField, Field, TextAreaField } from "@/components/field";
import { PatientSummary } from "@/components/patient-summary";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { VitalsForm } from "@/components/vitals-form";
import { VitalsList } from "@/components/vitals-list";
import { recordAudit } from "@/lib/audit";
import { requireClinic } from "@/lib/auth";
import { loadIcd10, searchIcd10 } from "@/lib/clinical/reference";
import { t } from "@/lib/i18n";
import { listMemberNames } from "@/lib/queries";
import { can } from "@/lib/roles";
import { formatManilaDate, formatManilaDateTime } from "@/lib/time";
import { uuidSchema } from "@/lib/validation/common";
import { NOTE_SECTION_MAX } from "@/lib/validation/visit";
import { parseNote } from "@/lib/visit-templates";
import { VITALS_COLUMNS } from "@/lib/vitals";

export const metadata: Metadata = { title: t("visits.note") };

export default async function VisitPage({
  params,
  searchParams,
}: PageProps<"/c/[clinicId]/patients/[patientId]/visits/[visitId]">) {
  const { clinicId, patientId, visitId } = await params;
  if (!uuidSchema.safeParse(patientId).success || !uuidSchema.safeParse(visitId).success)
    notFound();
  const { supabase, member } = await requireClinic(clinicId);
  const rawIcd = (await searchParams).icd;
  const icdQuery = (typeof rawIcd === "string" ? rawIcd : "").slice(0, 80);

  const [{ data: patient }, { data: visit }] = await Promise.all([
    supabase
      .from("patients")
      .select("id, first_name, middle_name, last_name, sex, dob, blood_type, allergies")
      .eq("id", patientId)
      .eq("clinic_id", clinicId)
      .is("deleted_at", null)
      .maybeSingle(),
    supabase
      .from("visits")
      .select("id, visit_type, status, started_at, locked_at, locked_by, doctor_id, note")
      .eq("id", visitId)
      .eq("clinic_id", clinicId)
      .eq("patient_id", patientId)
      .is("deleted_at", null)
      .maybeSingle(),
  ]);
  if (!patient || !visit) notFound();

  // Opening a visit note is audited (CLAUDE.md rule 3).
  await recordAudit(supabase, {
    clinicId,
    action: "view",
    entity: "visits",
    entityId: visitId,
  });

  const [
    names,
    { data: vitals },
    { data: diagnoses },
    { data: addenda },
    { data: others },
  ] = await Promise.all([
    listMemberNames(supabase, clinicId),
    supabase
      .from("vitals")
      .select(VITALS_COLUMNS)
      .eq("visit_id", visitId)
      .is("deleted_at", null)
      .order("measured_at", { ascending: false }),
    supabase
      .from("diagnoses")
      .select("id, icd10_code, description, is_primary")
      .eq("visit_id", visitId)
      .is("deleted_at", null)
      .order("is_primary", { ascending: false })
      .order("created_at"),
    supabase
      .from("visit_addenda")
      .select("id, author_id, body, created_at")
      .eq("visit_id", visitId)
      .order("created_at"),
    supabase
      .from("visits")
      .select(
        "id, visit_type, status, started_at, diagnoses(description, is_primary, deleted_at)",
      )
      .eq("clinic_id", clinicId)
      .eq("patient_id", patientId)
      .neq("id", visitId)
      .is("deleted_at", null)
      .order("started_at", { ascending: false })
      .limit(20),
  ]);

  const isDoctor = can.writeClinicalNotes(member.roles);
  const open = visit.status === "open";
  const canWrite = isDoctor && open;
  const canVitals = can.recordVitals(member.roles) && open;
  const sections = parseNote(visit.note);
  const allergies = Array.isArray(patient.allergies)
    ? patient.allergies.filter((item): item is string => typeof item === "string")
    : [];
  const here = `/c/${clinicId}/patients/${patientId}/visits/${visitId}`;
  const icd = canWrite ? await loadIcd10() : undefined;
  const icdResults = icd?.available && icdQuery ? searchIcd10(icd.entries, icdQuery) : [];

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <PatientSummary patient={patient} allergies={allergies} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold" data-testid="visit-heading">
            {t(`visitTypes.${visit.visit_type}`)} · {formatManilaDate(visit.started_at)} ·{" "}
            <span data-testid="visit-status">
              {open ? t("visits.open") : t("visits.locked")}
            </span>
          </h2>
          <p className="text-sm text-muted-foreground">
            {t("visits.startedBy", {
              time: formatManilaDateTime(visit.started_at),
              name: names.get(visit.doctor_id) ?? "",
            })}
            {visit.locked_at
              ? ` · ${t("visits.lockedBy", {
                  time: formatManilaDateTime(visit.locked_at),
                  name: (visit.locked_by && names.get(visit.locked_by)) || "",
                })}`
              : ""}
          </p>
        </div>
        <Button asChild variant="outline">
          <Link href={`/c/${clinicId}/patients/${patientId}`}>
            {t("visits.backToPatient")}
          </Link>
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>
                <h3>{t("vitals.title")}</h3>
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <VitalsList clinicId={clinicId} rows={vitals ?? []} removable={canVitals} />
              {canVitals ? (
                <VitalsForm clinicId={clinicId} patientId={patientId} returnTo={here} />
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>
                <h3>{t("visits.note")}</h3>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {canWrite ? (
                <ActionForm action={saveVisitNote} submitLabel="visits.save">
                  <input type="hidden" name="clinicId" value={clinicId} />
                  <input type="hidden" name="visitId" value={visitId} />
                  {sections.map((section) => (
                    <TextAreaField
                      key={section.key}
                      name={`section:${section.key}`}
                      label={section.label}
                      defaultValue={section.text}
                      maxLength={NOTE_SECTION_MAX}
                      rows={4}
                    />
                  ))}
                  <CheckField name="lock" label={t("visits.lockLabel")} />
                </ActionForm>
              ) : (
                <div className="flex flex-col gap-4" data-testid="visit-note">
                  {open && !isDoctor ? (
                    <p className="text-sm text-muted-foreground">
                      {t("visits.readOnly")}
                    </p>
                  ) : null}
                  {sections.map((section) => (
                    <div key={section.key}>
                      <h4 className="text-sm font-semibold">{section.label}</h4>
                      <p className="whitespace-pre-wrap">
                        {section.text || (
                          <span className="text-muted-foreground">
                            {t("visits.nothingWritten")}
                          </span>
                        )}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>
                <h3>{t("visits.diagnoses")}</h3>
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {(diagnoses ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("visits.noDiagnoses")}</p>
              ) : (
                <ul className="flex flex-col divide-y" data-testid="diagnoses">
                  {(diagnoses ?? []).map((diagnosis) => (
                    <li
                      key={diagnosis.id}
                      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0"
                    >
                      <p className="font-medium">
                        {diagnosis.icd10_code ? `${diagnosis.icd10_code} · ` : ""}
                        {diagnosis.description}
                        {diagnosis.is_primary ? (
                          <span className="font-normal text-muted-foreground">
                            {" "}
                            · {t("visits.primary")}
                          </span>
                        ) : null}
                      </p>
                      {canWrite ? (
                        <ActionForm
                          action={removeDiagnosis}
                          submitLabel="visits.removeDiagnosis"
                          submitVariant="outline"
                          className="flex flex-col gap-1"
                        >
                          <input type="hidden" name="clinicId" value={clinicId} />
                          <input type="hidden" name="visitId" value={visitId} />
                          <input type="hidden" name="diagnosisId" value={diagnosis.id} />
                        </ActionForm>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
              {canWrite ? (
                <>
                  <ActionForm
                    resetOnSuccess
                    action={addDiagnosis}
                    submitLabel="visits.addDiagnosis"
                  >
                    <input type="hidden" name="clinicId" value={clinicId} />
                    <input type="hidden" name="visitId" value={visitId} />
                    <Field
                      name="description"
                      label={t("visits.diagnosisText")}
                      required
                      maxLength={300}
                      autoComplete="off"
                    />
                    <CheckField name="isPrimary" label={t("visits.markPrimary")} />
                  </ActionForm>
                  {icd?.available ? (
                    <div className="flex flex-col gap-3 border-t pt-4">
                      <form method="get" role="search" className="flex flex-col gap-1.5">
                        <Label htmlFor="icd">{t("visits.icdSearch")}</Label>
                        <div className="flex gap-2">
                          <Input
                            id="icd"
                            name="icd"
                            type="search"
                            defaultValue={icdQuery}
                            autoComplete="off"
                          />
                          <Button type="submit" variant="outline">
                            {t("patients.search")}
                          </Button>
                        </div>
                      </form>
                      {icdQuery && icdResults.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                          {t("visits.icdNoResults")}
                        </p>
                      ) : null}
                      <ul className="flex flex-col divide-y">
                        {icdResults.map((entry) => (
                          <li
                            key={entry.code}
                            className="flex flex-wrap items-center justify-between gap-2 py-2"
                          >
                            <span>
                              <span className="font-medium">{entry.code}</span> ·{" "}
                              {entry.description}
                            </span>
                            <ActionForm
                              action={addDiagnosis}
                              submitLabel="visits.icdAdd"
                              submitVariant="outline"
                              className="flex flex-col gap-1"
                            >
                              <input type="hidden" name="clinicId" value={clinicId} />
                              <input type="hidden" name="visitId" value={visitId} />
                              <input type="hidden" name="icd10Code" value={entry.code} />
                              <input
                                type="hidden"
                                name="description"
                                value={entry.description}
                              />
                            </ActionForm>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground" data-testid="icd-notice">
                      {t("visits.icdNotLoaded")}
                    </p>
                  )}
                </>
              ) : null}
            </CardContent>
          </Card>

          {open ? null : (
            <Card>
              <CardHeader>
                <CardTitle>
                  <h3>{t("visits.addenda")}</h3>
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                {(addenda ?? []).length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t("visits.noAddenda")}</p>
                ) : (
                  <ul className="flex flex-col divide-y" data-testid="addenda">
                    {(addenda ?? []).map((addendum) => (
                      <li key={addendum.id} className="py-3 first:pt-0 last:pb-0">
                        <p className="text-sm text-muted-foreground">
                          {names.get(addendum.author_id) ?? ""} ·{" "}
                          {formatManilaDateTime(addendum.created_at)}
                        </p>
                        <p className="whitespace-pre-wrap">{addendum.body}</p>
                      </li>
                    ))}
                  </ul>
                )}
                {isDoctor ? (
                  <ActionForm
                    resetOnSuccess
                    action={addAddendum}
                    submitLabel="visits.addAddendum"
                  >
                    <input type="hidden" name="clinicId" value={clinicId} />
                    <input type="hidden" name="visitId" value={visitId} />
                    <TextAreaField
                      name="body"
                      label={t("visits.addendum")}
                      required
                      maxLength={5000}
                    />
                  </ActionForm>
                ) : null}
              </CardContent>
            </Card>
          )}
        </div>

        <aside aria-labelledby="previous-visits" className="flex flex-col gap-3">
          <h3 id="previous-visits" className="font-semibold">
            {t("visits.previous")}
          </h3>
          {(others ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("visits.noPrevious")}</p>
          ) : (
            <ul className="flex flex-col divide-y rounded-lg border bg-card">
              {(others ?? []).map((other) => {
                const shown = other.diagnoses
                  .filter((diagnosis) => !diagnosis.deleted_at)
                  .sort((a, b) => Number(b.is_primary) - Number(a.is_primary))[0];
                return (
                  <li key={other.id}>
                    <Link
                      href={`/c/${clinicId}/patients/${patientId}/visits/${other.id}`}
                      className="flex min-h-14 flex-col justify-center px-3 py-2 hover:bg-accent/60"
                    >
                      <span className="font-medium">
                        {formatManilaDate(other.started_at)} ·{" "}
                        {t(`visitTypes.${other.visit_type}`)}
                      </span>
                      <span className="text-sm text-muted-foreground">
                        {shown?.description ??
                          (other.status === "open"
                            ? t("visits.open")
                            : t("visits.locked"))}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>
      </div>
    </div>
  );
}
