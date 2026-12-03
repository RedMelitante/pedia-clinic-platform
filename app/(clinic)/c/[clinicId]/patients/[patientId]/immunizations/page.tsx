import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { recordDose, removeDose, verifyDose } from "@/app/actions/immunizations";
import { auditPrint } from "@/app/actions/print";
import { ActionForm } from "@/components/action-form";
import { CheckField, Field, SelectField, TextAreaField } from "@/components/field";
import { ForecastPanel } from "@/components/forecast-panel";
import { PatientSummary } from "@/components/patient-summary";
import { PrintButton } from "@/components/print-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { recordAudit } from "@/lib/audit";
import { requireClinic } from "@/lib/auth";
import { forecast } from "@/lib/clinical/immunization";
import { loadSchedules, vaccineOptions } from "@/lib/clinical/immunization-data";
import { t } from "@/lib/i18n";
import { can } from "@/lib/roles";
import { formatPlainDate, manilaIsoDate } from "@/lib/time";
import { uuidSchema } from "@/lib/validation/common";
import { DOSE_SOURCES } from "@/lib/validation/immunization";

export const metadata: Metadata = { title: t("immunizations.title") };

export default async function ImmunizationsPage({
  params,
}: PageProps<"/c/[clinicId]/patients/[patientId]/immunizations">) {
  const { clinicId, patientId } = await params;
  if (!uuidSchema.safeParse(patientId).success) notFound();
  const { supabase, clinic, member } = await requireClinic(clinicId);

  const { data: patient } = await supabase
    .from("patients")
    .select("id, first_name, middle_name, last_name, sex, dob, blood_type, allergies")
    .eq("id", patientId)
    .eq("clinic_id", clinicId)
    .is("deleted_at", null)
    .maybeSingle();
  if (!patient) notFound();

  await recordAudit(supabase, {
    clinicId,
    action: "view",
    entity: "immunizations",
    entityId: patientId,
  });

  const [{ data: doses }, scheduleData] = await Promise.all([
    supabase
      .from("immunizations")
      .select(
        "id, vaccine_code, vaccine_name, dose_label, product_name, lot_no, expiry_date, site, route, given_on, source, is_historical, verified_at, notes",
      )
      .eq("clinic_id", clinicId)
      .eq("patient_id", patientId)
      .is("deleted_at", null)
      .order("given_on")
      .order("created_at"),
    loadSchedules(),
  ]);
  const rows = doses ?? [];
  const today = manilaIsoDate(new Date());
  const result = forecast(
    patient,
    rows.map((row) => ({
      id: row.id,
      vaccineCode: row.vaccine_code,
      givenOn: row.given_on,
      verified: row.verified_at !== null,
    })),
    scheduleData.schedules,
    today,
  );

  const isDoctor = can.recordClinicDose(member.roles);
  const canEncode = can.encodeHistoricalDose(member.roles);
  const options = vaccineOptions(scheduleData);
  const allergies = Array.isArray(patient.allergies)
    ? patient.allergies.filter((item): item is string => typeof item === "string")
    : [];
  const printAction = auditPrint.bind(null, clinicId, "vaccine_record", patientId);

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <p className="hidden text-sm print:block">
        {clinic.name} · {t("immunizations.printedFor")} · {formatPlainDate(today)}
      </p>
      <PatientSummary patient={patient} allergies={allergies} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">{t("immunizations.title")}</h2>
        <div className="flex flex-wrap gap-2 print:hidden">
          <PrintButton onPrint={printAction} />
          <Button asChild variant="outline">
            <Link href={`/c/${clinicId}/patients/${patientId}`}>
              {t("visits.backToPatient")}
            </Link>
          </Button>
        </div>
      </div>

      <Card className="print:hidden">
        <CardHeader>
          <CardTitle>
            <h3>{t("immunizations.forecast")}</h3>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ForecastPanel
            schedules={scheduleData.schedules}
            result={result}
            uncodedCount={rows.filter((row) => row.vaccine_code === null).length}
          />
        </CardContent>
      </Card>

      <section aria-labelledby="record-heading" className="flex flex-col gap-3">
        <h3 id="record-heading" className="text-lg font-semibold">
          {t("immunizations.record")}
        </h3>
        {rows.length === 0 ? (
          <p className="text-muted-foreground">{t("immunizations.none")}</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-left text-sm" data-testid="dose-table">
              <thead className="bg-muted/50">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">
                    {t("immunizations.givenOn")}
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium">
                    {t("immunizations.vaccine")}
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium">
                    {t("immunizations.details")}
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium">
                    {t("immunizations.status")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((row) => (
                  <tr key={row.id} className="align-top">
                    <td className="px-3 py-2 whitespace-nowrap">
                      {formatPlainDate(row.given_on)}
                    </td>
                    <td className="px-3 py-2">
                      <span className="font-medium">{row.vaccine_name}</span>
                      {row.dose_label ? (
                        <span className="block text-muted-foreground">
                          {row.dose_label}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2">
                      {[
                        row.product_name,
                        row.lot_no ? t("immunizations.lot", { lot: row.lot_no }) : null,
                        row.expiry_date
                          ? t("immunizations.expires", {
                              date: formatPlainDate(row.expiry_date),
                            })
                          : null,
                        row.site,
                        row.route,
                        t(`immunizations.sources.${row.source}`),
                        row.notes,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className={
                          row.verified_at ? "" : "font-semibold text-destructive"
                        }
                      >
                        {row.verified_at
                          ? t("immunizations.verified")
                          : t("immunizations.unverified")}
                      </span>
                      {row.is_historical ? (
                        <span className="block text-muted-foreground">
                          {t("immunizations.historicalMark")}
                        </span>
                      ) : null}
                      {isDoctor ? (
                        <div className="mt-2 flex flex-wrap gap-2 print:hidden">
                          {row.verified_at ? null : (
                            <ActionForm
                              action={verifyDose}
                              submitLabel="immunizations.confirm"
                              className="flex flex-col gap-1"
                            >
                              <input type="hidden" name="clinicId" value={clinicId} />
                              <input type="hidden" name="patientId" value={patientId} />
                              <input type="hidden" name="doseId" value={row.id} />
                            </ActionForm>
                          )}
                          <ActionForm
                            action={removeDose}
                            submitLabel="immunizations.remove"
                            submitVariant="outline"
                            className="flex flex-col gap-1"
                          >
                            <input type="hidden" name="clinicId" value={clinicId} />
                            <input type="hidden" name="patientId" value={patientId} />
                            <input type="hidden" name="doseId" value={row.id} />
                          </ActionForm>
                        </div>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {canEncode ? (
        <Card className="print:hidden">
          <CardHeader>
            <CardTitle>
              <h3>{t("immunizations.recordDose")}</h3>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ActionForm
              resetOnSuccess
              action={recordDose}
              submitLabel="immunizations.save"
            >
              <input type="hidden" name="clinicId" value={clinicId} />
              <input type="hidden" name="patientId" value={patientId} />
              {isDoctor ? (
                <CheckField name="isHistorical" label={t("immunizations.historical")} />
              ) : (
                <>
                  <input type="hidden" name="isHistorical" value="on" />
                  <p className="text-sm text-muted-foreground">
                    {t("immunizations.historicalOnly")}
                  </p>
                </>
              )}
              {options.length > 0 ? (
                <SelectField
                  name="vaccineCode"
                  label={t("immunizations.vaccine")}
                  defaultValue=""
                >
                  <option value="">{t("immunizations.vaccineOther")}</option>
                  {options.map((option) => (
                    <option key={option.code} value={option.code}>
                      {option.name}
                    </option>
                  ))}
                </SelectField>
              ) : null}
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  name="vaccineName"
                  label={t("immunizations.vaccineName")}
                  hint={t("immunizations.vaccineNameHint")}
                  required={options.length === 0}
                  maxLength={120}
                  autoComplete="off"
                />
                <Field
                  name="doseLabel"
                  label={t("immunizations.doseLabel")}
                  hint={t("immunizations.doseLabelHint")}
                  maxLength={40}
                  autoComplete="off"
                />
                <Field
                  name="givenOn"
                  label={t("immunizations.givenOn")}
                  type="date"
                  required
                  min={patient.dob}
                  max={today}
                  defaultValue={today}
                />
                <SelectField
                  name="source"
                  label={t("immunizations.source")}
                  required
                  defaultValue={isDoctor ? "clinic_stock" : "given_elsewhere"}
                >
                  {DOSE_SOURCES.filter(
                    (source) => isDoctor || source !== "clinic_stock",
                  ).map((source) => (
                    <option key={source} value={source}>
                      {t(`immunizations.sources.${source}`)}
                    </option>
                  ))}
                </SelectField>
                <Field
                  name="productName"
                  label={t("immunizations.product")}
                  maxLength={120}
                  autoComplete="off"
                />
                <Field
                  name="lotNo"
                  label={t("immunizations.lotNo")}
                  maxLength={60}
                  autoComplete="off"
                />
                <Field name="expiryDate" label={t("immunizations.expiry")} type="date" />
                <Field
                  name="site"
                  label={t("immunizations.site")}
                  maxLength={60}
                  autoComplete="off"
                />
                <Field
                  name="route"
                  label={t("immunizations.route")}
                  maxLength={60}
                  autoComplete="off"
                />
              </div>
              <TextAreaField
                name="notes"
                label={t("immunizations.notes")}
                maxLength={500}
              />
            </ActionForm>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
