import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/page-header";
import { PrintButton } from "@/components/print-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { auditPrint } from "@/app/actions/print";
import { requireClinic } from "@/lib/auth";
import { PAYMENT_METHODS, summarize } from "@/lib/billing";
import { t } from "@/lib/i18n";
import { formatPesos } from "@/lib/money";
import { fullName } from "@/lib/patients";
import { listMemberNames } from "@/lib/queries";
import { formatPlainDate, isIsoDate, manilaIsoDate } from "@/lib/time";

export const metadata: Metadata = { title: t("reports.salesTitle") };

export default async function DailySalesPage({
  params,
  searchParams,
}: PageProps<"/c/[clinicId]/reports/sales">) {
  const { clinicId } = await params;
  const { supabase, clinic } = await requireClinic(clinicId);
  const today = manilaIsoDate(new Date());
  const raw = (await searchParams).date;
  const date = typeof raw === "string" && isIsoDate(raw) && raw <= today ? raw : today;

  const [{ data: charges }, { data: payments }, names] = await Promise.all([
    supabase
      .from("charges")
      .select("amount_centavos, deleted_at")
      .eq("clinic_id", clinicId)
      .eq("billed_on", date)
      .limit(2000),
    supabase
      .from("payments")
      .select(
        "id, method, amount_centavos, reference, hmo_name, hmo_loa_no, received_by, deleted_at, created_at, patients(first_name, middle_name, last_name)",
      )
      .eq("clinic_id", clinicId)
      .eq("paid_on", date)
      .order("created_at")
      .limit(2000),
    listMemberNames(supabase, clinicId),
  ]);
  const totals = summarize(charges ?? [], payments ?? []);
  const live = (payments ?? []).filter((payment) => !payment.deleted_at);
  const printAction = auditPrint.bind(null, clinicId, "sales_summary", clinicId);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div className="print:hidden">
        <PageHeader title={t("reports.salesTitle")}>
          <div className="flex flex-wrap gap-2">
            <PrintButton onPrint={printAction} />
            <Button asChild variant="outline">
              <Link href={`/c/${clinicId}/reports`}>{t("reports.backToReports")}</Link>
            </Button>
          </div>
        </PageHeader>
      </div>
      <form method="get" className="flex flex-wrap items-end gap-3 print:hidden">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="date">{t("reports.salesDate")}</Label>
          <Input id="date" name="date" type="date" defaultValue={date} max={today} />
        </div>
        <Button type="submit">{t("reports.show")}</Button>
      </form>

      <div>
        <p className="hidden text-lg font-semibold print:block">{clinic.name}</p>
        <p className="font-medium" data-testid="sales-date">
          {t("reports.salesTitle")} · {formatPlainDate(date)}
        </p>
        <p className="text-sm text-muted-foreground">{t("billing.internalNote")}</p>
      </div>

      <Card data-testid="sales-totals">
        <CardHeader>
          <CardTitle>
            <h2>{t("reports.revenue")}</h2>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2">
            {PAYMENT_METHODS.map((method) => (
              <div key={method} className="col-span-2 grid grid-cols-subgrid">
                <dt>{t(`billing.methods.${method}`)}</dt>
                <dd className="text-right" data-testid={`sales-${method}`}>
                  {formatPesos(totals.byMethod[method])}
                </dd>
              </div>
            ))}
            <dt className="border-t pt-2 font-semibold">{t("reports.totalReceived")}</dt>
            <dd
              className="border-t pt-2 text-right font-semibold"
              data-testid="sales-received"
            >
              {formatPesos(totals.paid)}
            </dd>
            <dt>{t("reports.totalCharged")}</dt>
            <dd className="text-right" data-testid="sales-charged">
              {formatPesos(totals.charged)}
            </dd>
          </dl>
          {totals.voided > 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">
              {t("reports.salesVoided", { count: totals.voided })}
            </p>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>{t("reports.salesPayments")}</h2>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {live.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("reports.salesNone")}</p>
          ) : (
            <ul className="flex flex-col divide-y" data-testid="sales-payments">
              {live.map((payment) => (
                <li
                  key={payment.id}
                  className="flex flex-wrap items-start justify-between gap-x-4 py-2"
                >
                  <div>
                    <p className="font-medium">
                      {payment.patients ? fullName(payment.patients) : ""}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {[
                        t(`billing.methods.${payment.method}`),
                        payment.hmo_name,
                        payment.reference
                          ? t("billing.ref", { reference: payment.reference })
                          : null,
                        payment.hmo_loa_no
                          ? t("billing.loa", { loa: payment.hmo_loa_no })
                          : null,
                        payment.received_by && names.get(payment.received_by)
                          ? t("reports.received", {
                              name: names.get(payment.received_by)!,
                            })
                          : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <p className="font-medium">{formatPesos(payment.amount_centavos)}</p>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
