import { saveVitals } from "@/app/actions/visits";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { t } from "@/lib/i18n";

/** Vitals entry. Every box is optional, but at least one must be filled. */
export function VitalsForm({
  clinicId,
  patientId,
  returnTo,
}: {
  clinicId: string;
  patientId: string;
  returnTo?: string;
}) {
  const decimal = { inputMode: "decimal", autoComplete: "off" } as const;
  const whole = { inputMode: "numeric", autoComplete: "off" } as const;
  return (
    <ActionForm action={saveVitals} submitLabel="vitals.save">
      <input type="hidden" name="clinicId" value={clinicId} />
      <input type="hidden" name="patientId" value={patientId} />
      {returnTo ? <input type="hidden" name="returnTo" value={returnTo} /> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="weightKg" label={t("vitals.weight")} {...decimal} />
        <Field name="tempC" label={t("vitals.temp")} {...decimal} />
        <Field name="lengthCm" label={t("vitals.length")} {...decimal} />
        <Field name="heightCm" label={t("vitals.height")} {...decimal} />
        <Field name="headCircCm" label={t("vitals.headCirc")} {...decimal} />
        <Field name="heartRate" label={t("vitals.heartRate")} {...whole} />
        <Field name="respRate" label={t("vitals.respRate")} {...whole} />
        <Field name="o2Sat" label={t("vitals.o2Sat")} {...whole} />
      </div>
    </ActionForm>
  );
}
