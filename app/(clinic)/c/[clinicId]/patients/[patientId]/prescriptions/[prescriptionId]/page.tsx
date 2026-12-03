import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import {
  addFromFavourite,
  addPrescriptionItem,
  finalizePrescription,
  removeFavourite,
  removePrescriptionItem,
  voidPrescription,
} from "@/app/actions/prescriptions";
import { auditPrint } from "@/app/actions/print";
import { ActionForm } from "@/components/action-form";
import { DoctorLetterhead, SignatureBlock } from "@/components/doctor-letterhead";
import { CheckField, Field, TextAreaField } from "@/components/field";
import { PrintButton } from "@/components/print-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { recordAudit } from "@/lib/audit";
import { requireClinic } from "@/lib/auth";
import { calculateDose, searchRules } from "@/lib/clinical/dosing";
import { loadDosingRules } from "@/lib/clinical/dosing-data";
import { ageInDays } from "@/lib/clinical/growth";
import { t } from "@/lib/i18n";
import { ageToday, fullName } from "@/lib/patients";
import { loadDoctorHeader } from "@/lib/queries";
import { can } from "@/lib/roles";
import { formatManilaDate, manilaIsoDate } from "@/lib/time";
import { uuidSchema } from "@/lib/validation/common";
import { gramsToKgText } from "@/lib/vitals";

export const metadata: Metadata = { title: t("prescriptions.heading") };

const ITEM_COLUMNS =
  "id, generic_name, brand_name, strength, form, dose, frequency, duration, quantity, instructions, is_dangerous_drug";

type Item = {
  id: string;
  generic_name: string;
  brand_name: string | null;
  strength: string | null;
  form: string | null;
  dose: string | null;
  frequency: string | null;
  duration: string | null;
  quantity: string | null;
  instructions: string | null;
  is_dangerous_drug: boolean;
};

function ItemText({ item }: { item: Item }) {
  return (
    <div>
      <p className="font-semibold">
        {item.generic_name}
        {item.brand_name ? ` (${item.brand_name})` : ""}
        {[item.strength, item.form].filter(Boolean).length > 0
          ? ` ${[item.strength, item.form].filter(Boolean).join(" ")}`
          : ""}
        {item.quantity ? ` · #${item.quantity}` : ""}
      </p>
      <p>{[item.dose, item.frequency, item.duration].filter(Boolean).join(" · ")}</p>
      {item.instructions ? (
        <p className="whitespace-pre-wrap">{item.instructions}</p>
      ) : null}
    </div>
  );
}

export default async function PrescriptionPage({
  params,
  searchParams,
}: PageProps<"/c/[clinicId]/patients/[patientId]/prescriptions/[prescriptionId]">) {
  const { clinicId, patientId, prescriptionId } = await params;
  if (
    !uuidSchema.safeParse(patientId).success ||
    !uuidSchema.safeParse(prescriptionId).success
  )
    notFound();
  const { supabase, user, clinic, member } = await requireClinic(clinicId);
  const rawDrug = (await searchParams).drug;
  const drugQuery = (typeof rawDrug === "string" ? rawDrug : "").slice(0, 80);

  const [{ data: patient }, { data: rx }] = await Promise.all([
    supabase
      .from("patients")
      .select("id, first_name, middle_name, last_name, sex, dob, allergies")
      .eq("id", patientId)
      .eq("clinic_id", clinicId)
      .is("deleted_at", null)
      .maybeSingle(),
    supabase
      .from("prescriptions")
      .select("id, doctor_id, weight_used_g, status, created_at, finalized_at")
      .eq("id", prescriptionId)
      .eq("clinic_id", clinicId)
      .eq("patient_id", patientId)
      .is("deleted_at", null)
      .maybeSingle(),
  ]);
  if (!patient || !rx) notFound();

  await recordAudit(supabase, {
    clinicId,
    action: "view",
    entity: "prescriptions",
    entityId: prescriptionId,
  });

  const isOwnDraft =
    rx.status === "draft" &&
    rx.doctor_id === user.id &&
    can.writeClinicalNotes(member.roles);
  const [{ data: items }, header, { data: favourites }, dosing] = await Promise.all([
    supabase
      .from("prescription_items")
      .select(ITEM_COLUMNS)
      .eq("prescription_id", prescriptionId)
      .is("deleted_at", null)
      .order("position"),
    loadDoctorHeader(supabase, rx.doctor_id, user.id),
    isOwnDraft
      ? supabase
          .from("prescription_favourites")
          .select(ITEM_COLUMNS)
          .eq("clinic_id", clinicId)
          .is("deleted_at", null)
          .order("generic_name")
      : Promise.resolve({ data: [] as Item[] }),
    isOwnDraft ? loadDosingRules() : Promise.resolve(undefined),
  ]);
  const all = items ?? [];
  const printable = all.filter((item) => !item.is_dangerous_drug);
  const dangerous = all.filter((item) => item.is_dangerous_drug);
  const allergies = Array.isArray(patient.allergies)
    ? patient.allergies.filter((item): item is string => typeof item === "string")
    : [];
  const hidden = (
    <>
      <input type="hidden" name="clinicId" value={clinicId} />
      <input type="hidden" name="patientId" value={patientId} />
      <input type="hidden" name="prescriptionId" value={prescriptionId} />
    </>
  );
  const canPrint =
    rx.status === "final" && Boolean(header?.doctor.prcNo) && printable.length > 0;
  const printAction = auditPrint.bind(null, clinicId, "prescriptions", prescriptionId);
  const ageDays = ageInDays(patient.dob, manilaIsoDate(new Date()));
  const matchingRules =
    dosing?.available && drugQuery ? searchRules(dosing.rules, drugQuery) : [];

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <h1 className="text-2xl font-semibold tracking-tight">
          {t("prescriptions.heading")} ·{" "}
          <span data-testid="rx-status">{t(`prescriptions.status.${rx.status}`)}</span>
        </h1>
        <div className="flex flex-wrap gap-2">
          {canPrint ? <PrintButton onPrint={printAction} /> : null}
          <Button asChild variant="outline">
            <Link href={`/c/${clinicId}/patients/${patientId}`}>
              {t("visits.backToPatient")}
            </Link>
          </Button>
        </div>
      </div>

      {rx.status === "draft" ? (
        <p
          role="note"
          className="rounded-md border border-dashed p-3 text-sm print:hidden"
        >
          {t("prescriptions.draftNotice")}
        </p>
      ) : null}
      {rx.status === "void" ? (
        <p
          role="alert"
          className="rounded-md border border-destructive p-3 font-semibold"
        >
          {t("prescriptions.voidNotice")}
        </p>
      ) : null}
      {dangerous.length > 0 ? (
        <div
          role="note"
          className="rounded-md border border-dashed p-3 text-sm print:hidden"
        >
          <p>{t("prescriptions.dangerousNotice")}</p>
          <ul className="mt-2 list-inside list-disc" data-testid="dangerous-items">
            {dangerous.map((item) => (
              <li key={item.id}>{item.generic_name}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* The sheet that is printed. A draft or void sheet is hidden from print. */}
      <article
        className={`rounded-lg border bg-card p-6 ${canPrint ? "print:border-0 print:p-0" : "print:hidden"}`}
        data-testid="rx-sheet"
      >
        {header ? <DoctorLetterhead doctor={header.doctor} clinic={clinic} /> : null}
        <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm sm:grid-cols-[auto_1fr_auto_1fr]">
          <dt className="font-medium">{t("prescriptions.patient")}</dt>
          <dd>{fullName(patient)}</dd>
          <dt className="font-medium">{t("prescriptions.dateIssued")}</dt>
          <dd>{formatManilaDate(rx.finalized_at ?? rx.created_at)}</dd>
          <dt className="font-medium">{t("growth.age")}</dt>
          <dd>
            {ageToday(patient.dob)} · {t(`sex.${patient.sex}`)}
          </dd>
          <dt className="font-medium">
            {t("vitals.shortWeight", { value: "" }).split(" ")[0]}
          </dt>
          <dd>
            {rx.weight_used_g
              ? `${gramsToKgText(rx.weight_used_g)} kg`
              : t("growth.notAvailable")}
          </dd>
        </dl>
        {allergies.length > 0 ? (
          <p className="mt-2 text-sm font-medium text-destructive">
            {t("patients.allergies")}: {allergies.join(", ")}
          </p>
        ) : null}
        <p className="mt-4 font-serif text-3xl" aria-hidden>
          ℞
        </p>
        {all.length === 0 ? (
          <p className="text-muted-foreground">{t("prescriptions.noItems")}</p>
        ) : (
          <ol
            className="mt-2 flex list-decimal flex-col gap-4 pl-6"
            data-testid="rx-items"
          >
            {(isOwnDraft ? all : printable).map((item) => (
              <li key={item.id}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <ItemText item={item} />
                    {item.is_dangerous_drug ? (
                      <p className="text-sm font-semibold text-destructive print:hidden">
                        {t("prescriptions.dangerousMark")}
                      </p>
                    ) : null}
                  </div>
                  {isOwnDraft ? (
                    <ActionForm
                      action={removePrescriptionItem}
                      submitLabel="prescriptions.removeItem"
                      submitVariant="outline"
                      className="flex flex-col gap-1 print:hidden"
                    >
                      {hidden}
                      <input type="hidden" name="itemId" value={item.id} />
                    </ActionForm>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>
        )}
        {header ? (
          <SignatureBlock
            doctor={header.doctor}
            signatureUrl={rx.status === "final" ? header.signatureUrl : undefined}
          />
        ) : null}
      </article>

      {isOwnDraft ? (
        <>
          {(favourites ?? []).length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>
                  <h2>{t("prescriptions.favourites")}</h2>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="flex flex-col divide-y" data-testid="favourites">
                  {(favourites ?? []).map((favourite) => (
                    <li
                      key={favourite.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
                    >
                      <ItemText item={favourite} />
                      <div className="flex flex-wrap gap-2">
                        <ActionForm
                          action={addFromFavourite}
                          submitLabel="prescriptions.useFavourite"
                          className="flex flex-col gap-1"
                        >
                          {hidden}
                          <input type="hidden" name="favouriteId" value={favourite.id} />
                        </ActionForm>
                        <ActionForm
                          action={removeFavourite}
                          submitLabel="prescriptions.removeFavourite"
                          submitVariant="outline"
                          className="flex flex-col gap-1"
                        >
                          {hidden}
                          <input type="hidden" name="favouriteId" value={favourite.id} />
                        </ActionForm>
                      </div>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>
                <h2>{t("prescriptions.doseHelper")}</h2>
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3" data-testid="dose-helper">
              {!dosing?.available ? (
                <p className="text-sm text-muted-foreground">
                  {t("prescriptions.doseHelperOff")}
                </p>
              ) : !rx.weight_used_g ? (
                <p className="text-sm text-muted-foreground">
                  {t("prescriptions.doseHelperNoWeight")}
                </p>
              ) : (
                <>
                  <form method="get" role="search" className="flex flex-col gap-1.5">
                    <Label htmlFor="drug">{t("prescriptions.doseHelperSearch")}</Label>
                    <div className="flex gap-2">
                      <Input
                        id="drug"
                        name="drug"
                        type="search"
                        defaultValue={drugQuery}
                        autoComplete="off"
                      />
                      <Button type="submit" variant="outline">
                        {t("patients.search")}
                      </Button>
                    </div>
                  </form>
                  {drugQuery && matchingRules.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      {t("prescriptions.doseHelperNone")}
                    </p>
                  ) : null}
                  {matchingRules.map((rule) => (
                    <div key={rule.id} className="rounded-md border p-3 text-sm">
                      <p className="font-semibold">
                        {rule.genericName}
                        {rule.route ? ` · ${rule.route}` : ""}
                      </p>
                      {rule.indication ? <p>{rule.indication}</p> : null}
                      <ul className="mt-2 flex flex-col gap-2">
                        {rule.dosesPerDay.map((count) => {
                          const result = calculateDose(rule, {
                            weightKg: rx.weight_used_g! / 1000,
                            dosesPerDay: count,
                            ageDays,
                          });
                          return (
                            <li key={count}>
                              <span className="font-medium">
                                {t("prescriptions.doseHelperPerDay", { count })}:
                              </span>{" "}
                              {"refused" in result ? (
                                t(`prescriptions.doseHelperRefused.${result.refused}`)
                              ) : (
                                <>
                                  {t("prescriptions.doseHelperWorking", {
                                    mgMin: result.mgPerKg.min,
                                    mgMax: result.mgPerKg.max,
                                    basis: t(
                                      `prescriptions.doseHelperBasis.${result.basis}`,
                                    ),
                                    weight: gramsToKgText(rx.weight_used_g!),
                                  })}{" "}
                                  ={" "}
                                  {t("prescriptions.doseHelperResult", {
                                    min: result.perDose.min,
                                    max: result.perDose.max,
                                    dayMin: result.perDay.min,
                                    dayMax: result.perDay.max,
                                  })}
                                  {result.cappedBy.length > 0
                                    ? ` ${t("prescriptions.doseHelperCapped")}`
                                    : ""}
                                </>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                      {rule.notes ? <p className="mt-2">{rule.notes}</p> : null}
                    </div>
                  ))}
                  <p className="text-sm text-muted-foreground">
                    {t("prescriptions.doseHelperSource", {
                      source: dosing.source,
                      version: dosing.version,
                      reviewedBy: dosing.reviewedBy,
                    })}{" "}
                    {t("prescriptions.doseHelperDisclaimer")}
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>
                <h2>{t("prescriptions.addItem")}</h2>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ActionForm
                resetOnSuccess
                action={addPrescriptionItem}
                submitLabel="prescriptions.addItem"
              >
                {hidden}
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field
                    name="genericName"
                    label={t("prescriptions.genericName")}
                    required
                    maxLength={160}
                    autoComplete="off"
                  />
                  <Field
                    name="brandName"
                    label={t("prescriptions.brandName")}
                    maxLength={160}
                    autoComplete="off"
                  />
                  <Field
                    name="strength"
                    label={t("prescriptions.strength")}
                    maxLength={80}
                    autoComplete="off"
                  />
                  <Field
                    name="form"
                    label={t("prescriptions.form")}
                    maxLength={80}
                    autoComplete="off"
                  />
                  <Field
                    name="dose"
                    label={t("prescriptions.dose")}
                    maxLength={120}
                    autoComplete="off"
                  />
                  <Field
                    name="frequency"
                    label={t("prescriptions.frequency")}
                    maxLength={120}
                    autoComplete="off"
                  />
                  <Field
                    name="duration"
                    label={t("prescriptions.duration")}
                    maxLength={120}
                    autoComplete="off"
                  />
                  <Field
                    name="quantity"
                    label={t("prescriptions.quantity")}
                    maxLength={80}
                    autoComplete="off"
                  />
                </div>
                <TextAreaField
                  name="instructions"
                  label={t("prescriptions.instructions")}
                  maxLength={500}
                />
                <CheckField name="isDangerousDrug" label={t("prescriptions.dangerous")} />
                <CheckField
                  name="saveFavourite"
                  label={t("prescriptions.saveFavourite")}
                />
              </ActionForm>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>
                <h2>{t("prescriptions.finalize")}</h2>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ActionForm
                action={finalizePrescription}
                submitLabel="prescriptions.finalize"
              >
                {hidden}
                <CheckField name="confirm" label={t("prescriptions.finalizeConfirm")} />
              </ActionForm>
            </CardContent>
          </Card>
        </>
      ) : null}

      {rx.status === "final" &&
      rx.doctor_id === user.id &&
      can.writeClinicalNotes(member.roles) ? (
        <Card className="print:hidden">
          <CardHeader>
            <CardTitle>
              <h2>{t("prescriptions.void")}</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ActionForm
              action={voidPrescription}
              submitLabel="prescriptions.void"
              submitVariant="destructive"
            >
              {hidden}
              <CheckField name="confirm" label={t("prescriptions.voidConfirm")} />
            </ActionForm>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
