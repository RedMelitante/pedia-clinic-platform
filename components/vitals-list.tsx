import { removeVitals } from "@/app/actions/visits";
import { ActionForm } from "@/components/action-form";
import { t } from "@/lib/i18n";
import { formatManilaDateTime } from "@/lib/time";
import { vitalsParts, type VitalsRow } from "@/lib/vitals";

/** Recorded vitals, newest first. `removable` adds a button to take off a wrong entry. */
export function VitalsList({
  clinicId,
  rows,
  removable = false,
}: {
  clinicId: string;
  rows: VitalsRow[];
  removable?: boolean;
}) {
  if (rows.length === 0)
    return <p className="text-sm text-muted-foreground">{t("vitals.none")}</p>;
  return (
    <ul className="flex flex-col divide-y" data-testid="vitals-list">
      {rows.map((row) => (
        <li
          key={row.id}
          className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0"
        >
          <p>
            <span className="block text-sm text-muted-foreground">
              {formatManilaDateTime(row.measured_at)}
            </span>
            <span className="font-medium">{vitalsParts(row).join(" · ")}</span>
          </p>
          {removable ? (
            <ActionForm
              action={removeVitals}
              submitLabel="vitals.remove"
              submitVariant="outline"
              className="flex flex-col gap-1"
            >
              <input type="hidden" name="clinicId" value={clinicId} />
              <input type="hidden" name="vitalsId" value={row.id} />
            </ActionForm>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
