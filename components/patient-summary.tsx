import { t } from "@/lib/i18n";
import { ageToday, fullName } from "@/lib/patients";
import { formatPlainDate } from "@/lib/time";

type Props = {
  patient: {
    first_name: string;
    middle_name: string | null;
    last_name: string;
    sex: "male" | "female";
    dob: string;
    blood_type: string | null;
  };
  allergies: string[];
};

/**
 * The header shown at the top of every patient screen: name, age, sex, and
 * allergies, always visible so they are never missed during a consult.
 */
export function PatientSummary({ patient, allergies }: Props) {
  return (
    <header className="flex flex-col gap-2 rounded-lg border bg-card p-4">
      <h1 className="text-2xl font-semibold tracking-tight">{fullName(patient)}</h1>
      <p className="text-base">
        <span className="font-semibold" data-testid="patient-age">
          {ageToday(patient.dob)}
        </span>
        {" · "}
        {t(`sex.${patient.sex}`)}
        {" · "}
        {t("patients.summaryBorn", { date: formatPlainDate(patient.dob) })}
        {patient.blood_type ? ` · ${t("patients.bloodType")} ${patient.blood_type}` : ""}
      </p>
      {allergies.length > 0 ? (
        <p className="font-medium text-destructive" data-testid="patient-allergies">
          {t("patients.allergies")}: {allergies.join(", ")}
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">{t("patients.noKnownAllergies")}</p>
      )}
    </header>
  );
}
