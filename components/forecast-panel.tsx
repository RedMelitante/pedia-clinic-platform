import type { Forecast, ForecastItem } from "@/lib/clinical/immunization";
import type { ScheduleData } from "@/lib/clinical/immunization-data";
import { t, type StringKey } from "@/lib/i18n";
import { formatPlainDate } from "@/lib/time";

function Group({
  title,
  items,
  emphasis = false,
}: {
  title: StringKey;
  items: ForecastItem[];
  emphasis?: boolean;
}) {
  if (items.length === 0) return null;
  return (
    <div>
      <h4 className={emphasis ? "font-semibold text-destructive" : "font-semibold"}>
        {t(title)} ({items.length})
      </h4>
      <ul className="list-inside list-disc text-sm">
        {items.map((item) => (
          <li key={`${item.vaccineCode}-${item.doseNumber}`}>
            {t("immunizations.item", { vaccine: item.vaccineName, dose: item.doseLabel })}
            {item.recommendedOn
              ? ` · ${t(
                  item.dependsOnEarlierDose
                    ? "immunizations.itemAfterEarlier"
                    : "immunizations.itemDate",
                  { date: formatPlainDate(item.recommendedOn) },
                )}`
              : ""}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Due, overdue and upcoming doses per schedule. Presentation only: the
 * forecast is computed by `lib/clinical/immunization.ts` from signed-off data.
 */
export function ForecastPanel({
  schedules,
  result,
  uncodedCount,
}: {
  schedules: ScheduleData["schedules"];
  result: Forecast;
  uncodedCount: number;
}) {
  if (schedules.length === 0) {
    return (
      <p
        role="note"
        data-testid="no-schedules"
        className="rounded-md border border-dashed p-3 text-sm"
      >
        {t("immunizations.noSchedules")}
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-4" data-testid="forecast">
      {result.reliesOnUnverified ? (
        <p role="note" className="rounded-md border border-dashed p-3 text-sm">
          {t("immunizations.reliesOnUnverified")}
        </p>
      ) : null}
      {uncodedCount > 0 ? (
        <p role="note" className="rounded-md border border-dashed p-3 text-sm">
          {t("immunizations.uncoded", { count: uncodedCount })}
        </p>
      ) : null}
      {schedules.map((schedule) => {
        const mine = (items: ForecastItem[]) =>
          items.filter((item) => item.scheduleId === schedule.id);
        const invalid = result.invalid.filter((item) => item.scheduleId === schedule.id);
        const overdue = mine(result.overdue);
        const due = mine(result.due);
        return (
          <section key={schedule.id} className="flex flex-col gap-3">
            <Group title="immunizations.overdue" items={overdue} emphasis />
            <Group title="immunizations.due" items={due} />
            {overdue.length + due.length === 0 ? (
              <p className="text-sm">{t("immunizations.nothingDue")}</p>
            ) : null}
            <Group title="immunizations.upcoming" items={mine(result.upcoming)} />
            <Group title="immunizations.pastMaxAge" items={mine(result.pastMaxAge)} />
            {invalid.length > 0 ? (
              <div>
                <h4 className="font-semibold">{t("immunizations.notCounted")}</h4>
                <ul className="list-inside list-disc text-sm">
                  {invalid.map((item) => (
                    <li key={item.givenDoseId}>
                      {item.vaccineCode} · {formatPlainDate(item.givenOn)} ·{" "}
                      {t(`immunizations.reasons.${item.reason}`)}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <p className="text-sm text-muted-foreground">
              {t("immunizations.schedule", {
                source: schedule.source,
                version: schedule.version,
                reviewedBy: schedule.reviewedBy,
              })}
            </p>
          </section>
        );
      })}
      <p className="text-sm text-muted-foreground">{t("immunizations.suggestion")}</p>
    </div>
  );
}
