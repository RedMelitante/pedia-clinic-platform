"use client";

import { useState, useTransition } from "react";

import { lookupGuardian, type GuardianMatch } from "@/app/actions/patients";
import { CheckField, Field } from "@/components/field";
import { t } from "@/lib/i18n";

const RELATIONSHIPS = [
  "mother",
  "father",
  "grandmother",
  "grandfather",
  "aunt",
  "uncle",
  "guardian",
] as const;

/**
 * Guardian inputs used when registering a child or adding a guardian.
 * When the mobile number matches a guardian already on file, the form says so
 * before saving (sibling detection, PRD 3.2).
 */
export function GuardianFields({ clinicId }: { clinicId: string }) {
  const [match, setMatch] = useState<GuardianMatch>(null);
  const [, startTransition] = useTransition();

  return (
    <>
      <Field
        name="guardianMobile"
        label={t("patients.mobile")}
        hint={t("patients.mobileHint")}
        type="tel"
        inputMode="tel"
        autoComplete="off"
        maxLength={20}
        onBlur={(event) => {
          const value = event.currentTarget.value;
          startTransition(async () => setMatch(await lookupGuardian(clinicId, value)));
        }}
      />
      {match ? (
        <div
          role="status"
          data-testid="guardian-match"
          className="rounded-md bg-accent p-3 text-sm text-accent-foreground"
        >
          <p className="font-medium">
            {t("patients.existingGuardian", { name: match.name })}
          </p>
          {match.children.length > 0 ? (
            <p>
              {t("patients.existingGuardianChildren", {
                names: match.children.join(", "),
              })}
            </p>
          ) : null}
        </div>
      ) : null}
      <Field
        name="guardianName"
        label={t("patients.guardianName")}
        required
        maxLength={160}
        autoComplete="off"
      />
      <Field
        name="guardianRelationship"
        label={t("patients.relationship")}
        required
        maxLength={40}
        list="relationship-options"
        autoComplete="off"
      />
      <datalist id="relationship-options">
        {RELATIONSHIPS.map((key) => (
          <option key={key} value={t(`relationships.${key}`)} />
        ))}
      </datalist>
      <Field
        name="guardianEmail"
        label={t("patients.email")}
        type="email"
        autoComplete="off"
        maxLength={160}
      />
      <CheckField name="reminderConsent" label={t("patients.consent")} />
    </>
  );
}
