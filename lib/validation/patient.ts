import { z } from "zod";

import { normalizePhMobile } from "@/lib/phone";
import { optionalText, requiredText } from "./common";

export const SEXES = ["male", "female"] as const;
export const BLOOD_TYPES = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "errors.date");

/** Empty input → undefined; otherwise a number within typo-guard bounds. */
const optionalNumber = (min: number, max: number, integer = false) =>
  z
    .string()
    .trim()
    .transform((value, ctx) => {
      if (value === "") return undefined;
      const number = Number(value);
      if (!Number.isFinite(number) || (integer && !Number.isInteger(number))) {
        ctx.addIssue({ code: "custom", message: "errors.number" });
        return z.NEVER;
      }
      if (number < min || number > max) {
        ctx.addIssue({ code: "custom", message: "errors.outOfRange" });
        return z.NEVER;
      }
      return number;
    });

const optionalMobile = z
  .string()
  .trim()
  .transform((value, ctx) => {
    if (value === "") return undefined;
    const normalized = normalizePhMobile(value);
    if (!normalized) {
      ctx.addIssue({ code: "custom", message: "errors.mobile" });
      return z.NEVER;
    }
    return normalized;
  });

const optionalEmail = z
  .string()
  .trim()
  .toLowerCase()
  .transform((value) => (value === "" ? undefined : value))
  .pipe(z.email("errors.email").optional());

/** Comma- or line-separated allergy names → de-duplicated list. */
const allergies = z
  .string()
  .max(1000, "errors.tooLong")
  .transform((value) => [
    ...new Set(
      value
        .split(/[,\n]/)
        .map((item) => item.trim())
        .filter((item) => item !== ""),
    ),
  ]);

/** Bounds mirror the database checks; they catch typing mistakes only. */
const patientFields = {
  firstName: requiredText(80),
  middleName: optionalText(80),
  lastName: requiredText(80),
  sex: z.enum(SEXES, "errors.required"),
  dob: isoDate,
  birthWeightG: optionalNumber(200, 9000, true),
  birthLengthCm: optionalNumber(20, 70),
  gestationalAgeWeeks: optionalNumber(20, 45, true),
  gestationalAgeDays: optionalNumber(0, 6, true),
  bloodType: z
    .string()
    .transform((value) => (value === "" ? undefined : value))
    .pipe(z.enum(BLOOD_TYPES, "errors.invalid").optional()),
  allergies,
  notes: optionalText(2000),
};

const guardianFields = {
  guardianName: requiredText(160),
  guardianRelationship: requiredText(40),
  guardianMobile: optionalMobile,
  guardianEmail: optionalEmail,
  reminderConsent: z.boolean(),
};

export const registerPatientSchema = z.object({
  clinicId: z.uuid(),
  ...patientFields,
  ...guardianFields,
});

export const updatePatientSchema = z.object({
  clinicId: z.uuid(),
  patientId: z.uuid(),
  ...patientFields,
});

export const addGuardianSchema = z.object({
  clinicId: z.uuid(),
  patientId: z.uuid(),
  ...guardianFields,
  isPrimary: z.boolean(),
});

export const updateConsentSchema = z.object({
  clinicId: z.uuid(),
  patientId: z.uuid(),
  guardianId: z.uuid(),
  reminderConsent: z.boolean(),
});

export const lookupGuardianSchema = z.object({
  clinicId: z.uuid(),
  mobile: optionalMobile,
});
