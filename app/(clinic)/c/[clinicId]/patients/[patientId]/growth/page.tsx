import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { auditPrint } from "@/app/actions/print";
import { GrowthChart } from "@/components/growth-chart";
import { PatientSummary } from "@/components/patient-summary";
import { PrintButton } from "@/components/print-button";
import { Button } from "@/components/ui/button";
import { recordAudit } from "@/lib/audit";
import { requireClinic } from "@/lib/auth";
import { formatPediatricAge } from "@/lib/clinical/age";
import { loadGrowthData, tablesFor } from "@/lib/clinical/growth-data";
import { buildSeries, CHART_KINDS, type ChartKind } from "@/lib/growth-series";
import { t } from "@/lib/i18n";
import { formatPlainDate } from "@/lib/time";
import { uuidSchema } from "@/lib/validation/common";

export const metadata: Metadata = { title: t("growth.title") };

const decimals = (digits: number) =>
  new Intl.NumberFormat("en-PH", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });

export default async function GrowthPage({
  params,
  searchParams,
}: PageProps<"/c/[clinicId]/patients/[patientId]/growth">) {
  const { clinicId, patientId } = await params;
  if (!uuidSchema.safeParse(patientId).success) notFound();
  const { supabase } = await requireClinic(clinicId);
  const rawKind = (await searchParams).chart;
  const kind: ChartKind = CHART_KINDS.find((item) => item === rawKind) ?? "weight";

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
    entity: "growth_chart",
    entityId: patientId,
  });

  const [{ data: vitals }, reference] = await Promise.all([
    supabase
      .from("vitals")
      .select("id, measured_at, weight_g, length_cm, height_cm, head_circ_cm")
      .eq("clinic_id", clinicId)
      .eq("patient_id", patientId)
      .is("deleted_at", null)
      .order("measured_at")
      .limit(500),
    loadGrowthData(),
  ]);

  const series = buildSeries(kind, patient, vitals ?? [], (indicator, sex) =>
    tablesFor(reference, indicator, sex),
  );
  const allergies = Array.isArray(patient.allergies)
    ? patient.allergies.filter((item): item is string => typeof item === "string")
    : [];
  const base = `/c/${clinicId}/patients/${patientId}`;
  const valueFormat = decimals(kind === "bmi" ? 1 : 2);
  const xLabel =
    series.xAxis === "age"
      ? t("growth.xAge")
      : series.mode === "height"
        ? t("growth.xHeight")
        : t("growth.xLength");
  const unscored = series.points.filter((point) => !point.scored).length;
  const usedSources = reference.sources.filter((source) =>
    series.points.some((point) => point.scored?.dataset === source.dataset),
  );
  const ageUnits = {
    day: t("age.day"),
    week: t("age.week"),
    month: t("age.month"),
    year: t("age.year"),
  };
  const printAction = auditPrint.bind(null, clinicId, "growth_chart", patientId);

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <PatientSummary patient={patient} allergies={allergies} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">
          {t("growth.title")}: {t(`growth.charts.${kind}`)}
        </h2>
        <div className="flex flex-wrap gap-2 print:hidden">
          <PrintButton onPrint={printAction} />
          <Button asChild variant="outline">
            <Link href={base}>{t("visits.backToPatient")}</Link>
          </Button>
        </div>
      </div>

      <nav aria-label={t("growth.title")} className="flex flex-wrap gap-2 print:hidden">
        {CHART_KINDS.map((item) => (
          <Button key={item} asChild variant={item === kind ? "secondary" : "outline"}>
            <Link
              href={`${base}/growth?chart=${item}`}
              aria-current={item === kind ? "page" : undefined}
            >
              {t(`growth.charts.${item}`)}
            </Link>
          </Button>
        ))}
      </nav>

      {series.curves.length === 0 ? (
        <p
          role="note"
          data-testid="growth-no-reference"
          className="rounded-md border border-dashed p-3 text-sm"
        >
          {t("growth.noReference")}
        </p>
      ) : unscored > 0 ? (
        <p role="note" className="rounded-md border border-dashed p-3 text-sm">
          {t("growth.partialReference")}
        </p>
      ) : null}

      {series.points.length === 0 ? (
        <p className="text-muted-foreground">{t("growth.noPoints")}</p>
      ) : (
        <>
          <GrowthChart
            title={t(`growth.charts.${kind}`)}
            xLabel={xLabel}
            yLabel={t(`growth.yLabels.${kind}`)}
            points={series.points.map((point) => ({
              x: point.x,
              y: point.y,
              label: t("growth.pointLabel", {
                date: formatPlainDate(point.date),
                value: valueFormat.format(point.y),
              }),
            }))}
            curves={series.curves.map((curve) => ({
              label: curve.z > 0 ? `+${curve.z}` : String(curve.z).replace("-", "−"),
              points: curve.points,
            }))}
          />
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-left text-sm" data-testid="growth-table">
              <thead className="bg-muted/50">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">
                    {t("growth.date")}
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium">
                    {t("growth.age")}
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    {t(`growth.yLabels.${kind}`)}
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    {t("growth.zScore")}
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    {t("growth.percentile")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {[...series.points].reverse().map((point) => (
                  <tr key={point.id}>
                    <td className="px-3 py-2">{formatPlainDate(point.date)}</td>
                    <td className="px-3 py-2">
                      {formatPediatricAge(patient.dob, point.date, ageUnits)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {valueFormat.format(point.y)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {point.scored
                        ? decimals(2).format(point.scored.z)
                        : t("growth.notAvailable")}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {point.scored
                        ? decimals(1).format(point.scored.percentile)
                        : t("growth.notAvailable")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {usedSources.map((source) => (
        <p key={source.dataset} className="text-sm text-muted-foreground">
          {t("growth.source", source)}
        </p>
      ))}
      {series.curves.length > 0 ? (
        <p className="text-sm text-muted-foreground">{t("growth.suggestion")}</p>
      ) : null}
    </div>
  );
}
