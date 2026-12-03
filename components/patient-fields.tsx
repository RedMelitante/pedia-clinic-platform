import { Field, SelectField, TextAreaField } from "@/components/field";
import { t } from "@/lib/i18n";
import { BLOOD_TYPES, SEXES } from "@/lib/validation/patient";

export type PatientDefaults = {
  first_name?: string;
  middle_name?: string | null;
  last_name?: string;
  sex?: string;
  dob?: string;
  birth_weight_g?: number | null;
  birth_length_cm?: number | null;
  gestational_age_weeks?: number | null;
  gestational_age_days?: number | null;
  blood_type?: string | null;
  allergies?: string[];
  notes?: string | null;
};

const sectionClass = "flex flex-col gap-4";
const legendClass = "mb-2 text-base font-semibold";

/** Child and birth-detail inputs shared by the register and edit forms. */
export function PatientFields({
  defaults = {},
  maxDob,
}: {
  defaults?: PatientDefaults;
  maxDob: string;
}) {
  return (
    <>
      <fieldset className={sectionClass}>
        <legend className={legendClass}>{t("patients.childSection")}</legend>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field
            name="firstName"
            label={t("patients.firstName")}
            defaultValue={defaults.first_name ?? ""}
            required
            maxLength={80}
            autoComplete="off"
          />
          <Field
            name="middleName"
            label={t("patients.middleName")}
            defaultValue={defaults.middle_name ?? ""}
            maxLength={80}
            autoComplete="off"
          />
          <Field
            name="lastName"
            label={t("patients.lastName")}
            defaultValue={defaults.last_name ?? ""}
            required
            maxLength={80}
            autoComplete="off"
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            name="sex"
            label={t("patients.sex")}
            defaultValue={defaults.sex ?? ""}
            required
          >
            <option value="" disabled>
              {t("patients.choose")}
            </option>
            {SEXES.map((sex) => (
              <option key={sex} value={sex}>
                {t(`sex.${sex}`)}
              </option>
            ))}
          </SelectField>
          <Field
            name="dob"
            label={t("patients.dob")}
            type="date"
            defaultValue={defaults.dob ?? ""}
            max={maxDob}
            required
          />
        </div>
        <Field
          name="allergies"
          label={t("patients.allergies")}
          hint={t("patients.allergiesHint")}
          defaultValue={(defaults.allergies ?? []).join(", ")}
          maxLength={1000}
          autoComplete="off"
        />
      </fieldset>

      <fieldset className={sectionClass}>
        <legend className={legendClass}>{t("patients.birthSection")}</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            name="birthWeightG"
            label={t("patients.birthWeight")}
            inputMode="numeric"
            defaultValue={defaults.birth_weight_g ?? ""}
            autoComplete="off"
          />
          <Field
            name="birthLengthCm"
            label={t("patients.birthLength")}
            inputMode="decimal"
            defaultValue={defaults.birth_length_cm ?? ""}
            autoComplete="off"
          />
          <Field
            name="gestationalAgeWeeks"
            label={t("patients.gaWeeks")}
            inputMode="numeric"
            defaultValue={defaults.gestational_age_weeks ?? ""}
            autoComplete="off"
          />
          <Field
            name="gestationalAgeDays"
            label={t("patients.gaDays")}
            inputMode="numeric"
            defaultValue={defaults.gestational_age_days ?? ""}
            autoComplete="off"
          />
          <SelectField
            name="bloodType"
            label={t("patients.bloodType")}
            defaultValue={defaults.blood_type ?? ""}
          >
            <option value="">{t("patients.unknown")}</option>
            {BLOOD_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </SelectField>
        </div>
        <TextAreaField
          name="notes"
          label={t("patients.notes")}
          defaultValue={defaults.notes ?? ""}
          maxLength={2000}
        />
      </fieldset>
    </>
  );
}
