import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { addCharge, addPayment, voidCharge, voidPayment } from "@/app/actions/billing";
import { ActionForm } from "@/components/action-form";
import { Field, SelectField } from "@/components/field";
import { PatientSummary } from "@/components/patient-summary";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireClinic } from "@/lib/auth";
import { PAYMENT_METHODS, summarize } from "@/lib/billing";
import { t } from "@/lib/i18n";
import { formatPesos } from "@/lib/money";
import { can } from "@/lib/roles";
import { formatPlainDate } from "@/lib/time";
import type { FormState } from "@/lib/validation/common";
import { uuidSchema } from "@/lib/validation/common";

export const metadata: Metadata = { title: t("billing.title") };

function VoidForm({
  action,
  clinicId,
  patientId,
  entryId,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  clinicId: string;
  patientId: string;
  entryId: string;
}) {
  return (
    <details className="w-full sm:w-auto">
      <summary className="inline-flex min-h-11 min-w-11 cursor-pointer items-center text-sm font-medium text-primary underline-offset-4 hover:underline">
        {t("billing.void")}
      </summary>
      <ActionForm
        action={action}
        submitLabel="billing.void"
        submitVariant="destructive"
        className="mt-2 flex flex-col gap-2"
      >
        <input type="hidden" name="clinicId" value={clinicId} />
        <input type="hidden" name="patientId" value={patientId} />
        <input type="hidden" name="entryId" value={entryId} />
        <Field
          id={`reason-${entryId}`}
          name="reason"
          label={t("billing.voidReason")}
          required
          maxLength={200}
          autoComplete="off"
        />
      </ActionForm>
    </details>
  );
}

export default async function PatientBillingPage({
  params,
}: PageProps<"/c/[clinicId]/patients/[patientId]/billing">) {
  const { clinicId, patientId } = await params;
  if (!uuidSchema.safeParse(patientId).success) notFound();
  const { supabase, member } = await requireClinic(clinicId);
  const canBill = can.manageBilling(member.roles);

  const [
    { data: patient },
    { data: charges },
    { data: payments },
    { data: prices },
    { data: hmos },
  ] = await Promise.all([
    supabase
      .from("patients")
      .select("id, first_name, middle_name, last_name, sex, dob, blood_type, allergies")
      .eq("id", patientId)
      .eq("clinic_id", clinicId)
      .is("deleted_at", null)
      .maybeSingle(),
    supabase
      .from("charges")
      .select(
        "id, description, quantity, unit_centavos, amount_centavos, billed_on, deleted_at, void_reason",
      )
      .eq("clinic_id", clinicId)
      .eq("patient_id", patientId)
      .order("billed_on", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(500),
    supabase
      .from("payments")
      .select(
        "id, method, amount_centavos, reference, hmo_name, hmo_card_no, hmo_loa_no, paid_on, deleted_at, void_reason",
      )
      .eq("clinic_id", clinicId)
      .eq("patient_id", patientId)
      .order("paid_on", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(500),
    supabase
      .from("price_items")
      .select("id, name, category, price_centavos")
      .eq("clinic_id", clinicId)
      .eq("active", true)
      .is("deleted_at", null)
      .order("category")
      .order("name"),
    supabase
      .from("hmos")
      .select("id, name")
      .eq("clinic_id", clinicId)
      .is("deleted_at", null)
      .order("name"),
  ]);
  if (!patient) notFound();

  const totals = summarize(charges ?? [], payments ?? []);
  const allergies = Array.isArray(patient.allergies)
    ? patient.allergies.filter((item): item is string => typeof item === "string")
    : [];
  const hidden = (
    <>
      <input type="hidden" name="clinicId" value={clinicId} />
      <input type="hidden" name="patientId" value={patientId} />
    </>
  );

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <PatientSummary patient={patient} allergies={allergies} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold tracking-tight">{t("billing.title")}</h2>
        <Button asChild variant="outline">
          <Link href={`/c/${clinicId}/patients/${patientId}`}>
            {t("visits.backToPatient")}
          </Link>
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">{t("billing.internalNote")}</p>

      <dl
        className="grid grid-cols-3 gap-3 rounded-lg border bg-card p-4 text-center"
        data-testid="billing-totals"
      >
        <div>
          <dt className="text-sm text-muted-foreground">{t("billing.charged")}</dt>
          <dd className="text-lg font-semibold">{formatPesos(totals.charged)}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">{t("billing.paid")}</dt>
          <dd className="text-lg font-semibold">{formatPesos(totals.paid)}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">{t("billing.balance")}</dt>
          <dd
            className={`text-lg font-semibold ${totals.balance > 0 ? "text-destructive" : ""}`}
            data-testid="billing-balance"
          >
            {formatPesos(totals.balance)}
          </dd>
        </div>
      </dl>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card data-testid="charges-card">
          <CardHeader>
            <CardTitle>
              <h3>{t("billing.charges")}</h3>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {(charges ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("billing.noCharges")}</p>
            ) : (
              <ul className="flex flex-col divide-y" data-testid="charge-list">
                {(charges ?? []).map((charge) => (
                  <li
                    key={charge.id}
                    className={`flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-2 ${charge.deleted_at ? "text-muted-foreground line-through" : ""}`}
                  >
                    <div>
                      <p className="font-medium">
                        {t("billing.chargeLine", {
                          description: charge.description,
                          quantity: charge.quantity,
                        })}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {formatPlainDate(charge.billed_on)}
                        {charge.void_reason
                          ? ` · ${t("billing.voided", { reason: charge.void_reason })}`
                          : ""}
                      </p>
                    </div>
                    <p className="font-medium">
                      {formatPesos(charge.amount_centavos ?? 0)}
                    </p>
                    {canBill && !charge.deleted_at ? (
                      <VoidForm
                        action={voidCharge}
                        clinicId={clinicId}
                        patientId={patientId}
                        entryId={charge.id}
                      />
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
            {canBill ? (
              <div className="border-t pt-4">
                <h4 className="mb-3 font-medium">{t("billing.addCharge")}</h4>
                <ActionForm
                  resetOnSuccess
                  action={addCharge}
                  submitLabel="billing.addCharge"
                >
                  {hidden}
                  <SelectField
                    name="priceItemId"
                    label={t("billing.priceItem")}
                    defaultValue=""
                  >
                    <option value="">{t("billing.customItem")}</option>
                    {(prices ?? []).map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name} · {formatPesos(item.price_centavos)}
                      </option>
                    ))}
                  </SelectField>
                  <Field
                    name="quantity"
                    label={t("billing.quantity")}
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={999}
                    defaultValue={1}
                    required
                  />
                  <Field
                    name="description"
                    label={t("billing.description")}
                    hint={t("billing.descriptionHint")}
                    maxLength={160}
                    autoComplete="off"
                  />
                  <Field
                    id="charge-amount"
                    name="amount"
                    label={t("billing.unitPrice")}
                    inputMode="decimal"
                    autoComplete="off"
                  />
                </ActionForm>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card data-testid="payments-card">
          <CardHeader>
            <CardTitle>
              <h3>{t("billing.payments")}</h3>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {(payments ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("billing.noPayments")}</p>
            ) : (
              <ul className="flex flex-col divide-y" data-testid="payment-list">
                {(payments ?? []).map((payment) => (
                  <li
                    key={payment.id}
                    className={`flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-2 ${payment.deleted_at ? "text-muted-foreground line-through" : ""}`}
                  >
                    <div>
                      <p className="font-medium">
                        {t(`billing.methods.${payment.method}`)}
                        {payment.hmo_name ? ` · ${payment.hmo_name}` : ""}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {[
                          formatPlainDate(payment.paid_on),
                          payment.reference
                            ? t("billing.ref", { reference: payment.reference })
                            : null,
                          payment.hmo_loa_no
                            ? t("billing.loa", { loa: payment.hmo_loa_no })
                            : null,
                          payment.void_reason
                            ? t("billing.voided", { reason: payment.void_reason })
                            : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                    <p className="font-medium">{formatPesos(payment.amount_centavos)}</p>
                    {canBill && !payment.deleted_at ? (
                      <VoidForm
                        action={voidPayment}
                        clinicId={clinicId}
                        patientId={patientId}
                        entryId={payment.id}
                      />
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
            {canBill ? (
              <div className="border-t pt-4">
                <h4 className="mb-3 font-medium">{t("billing.addPayment")}</h4>
                <ActionForm
                  resetOnSuccess
                  action={addPayment}
                  submitLabel="billing.addPayment"
                >
                  {hidden}
                  <SelectField
                    name="method"
                    label={t("billing.method")}
                    defaultValue="cash"
                    required
                  >
                    {PAYMENT_METHODS.map((method) => (
                      <option key={method} value={method}>
                        {t(`billing.methods.${method}`)}
                      </option>
                    ))}
                  </SelectField>
                  <Field
                    id="payment-amount"
                    name="amount"
                    label={t("billing.amount")}
                    inputMode="decimal"
                    required
                    autoComplete="off"
                  />
                  <Field
                    name="reference"
                    label={t("billing.reference")}
                    hint={t("billing.referenceHint")}
                    maxLength={80}
                    autoComplete="off"
                  />
                  <fieldset className="flex flex-col gap-4 rounded-md border p-3">
                    <legend className="px-1 text-sm font-medium">
                      {t("billing.hmoDetails")}
                    </legend>
                    <SelectField name="hmoId" label={t("billing.hmo")} defaultValue="">
                      <option value="">{t("billing.chooseHmo")}</option>
                      {(hmos ?? []).map((hmo) => (
                        <option key={hmo.id} value={hmo.id}>
                          {hmo.name}
                        </option>
                      ))}
                    </SelectField>
                    <Field
                      name="hmoCardNo"
                      label={t("billing.hmoCardNo")}
                      maxLength={60}
                      autoComplete="off"
                    />
                    <Field
                      name="hmoLoaNo"
                      label={t("billing.hmoLoaNo")}
                      maxLength={60}
                      autoComplete="off"
                    />
                  </fieldset>
                </ActionForm>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
