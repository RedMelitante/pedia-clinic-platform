import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requireClinic } from "@/lib/auth";
import { PAYMENT_METHODS, summarize } from "@/lib/billing";
import { t } from "@/lib/i18n";
import { formatPesos } from "@/lib/money";
import { can } from "@/lib/roles";
import {
  addDays,
  formatPlainDate,
  isIsoDate,
  manilaDateTimeToUtc,
  manilaIsoDate,
  startOfWeek,
} from "@/lib/time";
import { VISIT_TYPES } from "@/lib/validation/appointment";

export const metadata: Metadata = { title: t("reports.title") };

const ROW_LIMIT = 5000;
const MAX_DAYS = 366;

export default async function ReportsPage({
  params,
  searchParams,
}: PageProps<"/c/[clinicId]/reports">) {
  const { clinicId } = await params;
  const { supabase, member } = await requireClinic(clinicId);
  const base = `/c/${clinicId}/reports`;
  const today = manilaIsoDate(new Date());
  const monthStart = `${today.slice(0, 8)}01`;

  if (!can.seeReports(member.roles)) {
    return (
      <div className="mx-auto flex max-w-3xl flex-col gap-6">
        <PageHeader title={t("reports.title")} />
        <p className="text-muted-foreground">{t("reports.ownersOnly")}</p>
        <div>
          <Button asChild>
            <Link href={`${base}/sales`}>{t("reports.salesLink")}</Link>
          </Button>
        </div>
      </div>
    );
  }

  const query = await searchParams;
  const pick = (value: unknown, fallback: string) =>
    typeof value === "string" && isIsoDate(value) ? value : fallback;
  let from = pick(query.from, monthStart);
  let to = pick(query.to, today);
  if (to < from) [from, to] = [to, from];
  if (addDays(from, MAX_DAYS) < to) to = addDays(from, MAX_DAYS);
  const startUtc = manilaDateTimeToUtc(from, "00:00").toISOString();
  const endUtc = manilaDateTimeToUtc(addDays(to, 1), "00:00").toISOString();

  // Counts and amounts only; no names or notes are read for reports.
  const [{ data: visits }, { count: doses }, { data: charges }, { data: payments }] =
    await Promise.all([
      supabase
        .from("visits")
        .select("patient_id, visit_type")
        .eq("clinic_id", clinicId)
        .is("deleted_at", null)
        .gte("started_at", startUtc)
        .lt("started_at", endUtc)
        .limit(ROW_LIMIT),
      supabase
        .from("immunizations")
        .select("id", { count: "exact", head: true })
        .eq("clinic_id", clinicId)
        .eq("is_historical", false)
        .is("deleted_at", null)
        .gte("given_on", from)
        .lte("given_on", to),
      supabase
        .from("charges")
        .select("amount_centavos, deleted_at")
        .eq("clinic_id", clinicId)
        .gte("billed_on", from)
        .lte("billed_on", to)
        .limit(ROW_LIMIT),
      supabase
        .from("payments")
        .select("amount_centavos, method, deleted_at")
        .eq("clinic_id", clinicId)
        .gte("paid_on", from)
        .lte("paid_on", to)
        .limit(ROW_LIMIT),
    ]);
  const visitRows = visits ?? [];
  const tooMany = [visitRows, charges ?? [], payments ?? []].some(
    (rows) => rows.length >= ROW_LIMIT,
  );
  const patientsSeen = new Set(visitRows.map((visit) => visit.patient_id)).size;
  const money = summarize(charges ?? [], payments ?? []);
  const presets = [
    { label: t("reports.today"), from: today, to: today },
    { label: t("reports.thisWeek"), from: startOfWeek(today), to: today },
    { label: t("reports.thisMonth"), from: monthStart, to: today },
  ];

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <PageHeader title={t("reports.title")}>
        <Button asChild variant="outline">
          <Link href={`${base}/sales`}>{t("reports.salesLink")}</Link>
        </Button>
      </PageHeader>

      <div className="flex flex-wrap gap-2">
        {presets.map((preset) => (
          <Button key={preset.label} asChild variant="outline">
            <Link href={`${base}?from=${preset.from}&to=${preset.to}`}>
              {preset.label}
            </Link>
          </Button>
        ))}
      </div>
      <form method="get" className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="from">{t("reports.from")}</Label>
          <Input id="from" name="from" type="date" defaultValue={from} max={today} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="to">{t("reports.to")}</Label>
          <Input id="to" name="to" type="date" defaultValue={to} max={today} />
        </div>
        <Button type="submit">{t("reports.show")}</Button>
      </form>
      <p className="font-medium" data-testid="report-range">
        {t("reports.range", { from: formatPlainDate(from), to: formatPlainDate(to) })}
      </p>
      {tooMany ? (
        <p role="alert" className="rounded-md border border-destructive p-3 text-sm">
          {t("reports.tooMany")}
        </p>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card data-testid="report-activity">
          <CardHeader>
            <CardTitle>
              <h2>{t("reports.activity")}</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2">
              <dt>{t("reports.patientsSeen")}</dt>
              <dd className="text-right font-semibold" data-testid="patients-seen">
                {patientsSeen}
              </dd>
              <dt>{t("reports.visits")}</dt>
              <dd className="text-right font-semibold">{visitRows.length}</dd>
              {VISIT_TYPES.map((type) => (
                <div
                  key={type}
                  className="col-span-2 grid grid-cols-subgrid pl-4 text-sm"
                >
                  <dt className="text-muted-foreground">{t(`visitTypes.${type}`)}</dt>
                  <dd className="text-right">
                    {visitRows.filter((visit) => visit.visit_type === type).length}
                  </dd>
                </div>
              ))}
              <dt>{t("reports.dosesGiven")}</dt>
              <dd className="text-right font-semibold">{doses ?? 0}</dd>
            </dl>
          </CardContent>
        </Card>

        <Card data-testid="report-revenue">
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
                  <dd className="text-right">{formatPesos(money.byMethod[method])}</dd>
                </div>
              ))}
              <dt className="border-t pt-2 font-semibold">
                {t("reports.totalReceived")}
              </dt>
              <dd
                className="border-t pt-2 text-right font-semibold"
                data-testid="total-received"
              >
                {formatPesos(money.paid)}
              </dd>
              <dt>{t("reports.totalCharged")}</dt>
              <dd className="text-right">{formatPesos(money.charged)}</dd>
            </dl>
            <p className="mt-3 text-sm text-muted-foreground">
              {t("billing.internalNote")}
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
