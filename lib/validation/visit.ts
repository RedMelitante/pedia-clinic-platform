import { z } from "zod";

import { VISIT_TYPES } from "@/lib/validation/appointment";
import { optionalText, requiredText, uuidSchema } from "@/lib/validation/common";

/**
 * Limits here only catch typing mistakes (the database has the same ones).
 * They are not clinical ranges. See docs/DECISIONS.md D31.
 */
const optionalNumber = (min: number, max: number, integer = false) =>
  z
    .string()
    .trim()
    .transform((value, context) => {
      if (value === "") return undefined;
      const number = Number(value);
      if (!Number.isFinite(number) || (integer && !Number.isInteger(number))) {
        context.addIssue({ code: "custom", message: "errors.number" });
        return z.NEVER;
      }
      if (number < min || number > max) {
        context.addIssue({ code: "custom", message: "errors.outOfRange" });
        return z.NEVER;
      }
      return number;
    })
    .optional();

const optionalUuid = z
  .union([uuidSchema, z.literal("")])
  .optional()
  .transform((value) => (value ? value : undefined));

export const vitalsSchema = z
  .object({
    clinicId: uuidSchema,
    patientId: uuidSchema,
    weightKg: optionalNumber(0.2, 200),
    lengthCm: optionalNumber(20, 220),
    heightCm: optionalNumber(20, 220),
    headCircCm: optionalNumber(15, 70),
    tempC: optionalNumber(30, 45),
    heartRate: optionalNumber(20, 300, true),
    respRate: optionalNumber(5, 150, true),
    o2Sat: optionalNumber(50, 100, true),
  })
  .refine(
    (value) =>
      [
        value.weightKg,
        value.lengthCm,
        value.heightCm,
        value.headCircCm,
        value.tempC,
        value.heartRate,
        value.respRate,
        value.o2Sat,
      ].some((item) => item !== undefined),
    { message: "errors.vitalsEmpty", path: ["form"] },
  );

/** Kilograms typed by staff to whole grams for storage. */
export function kgToGrams(kg: number): number {
  return Math.round(kg * 1000);
}

export const removeVitalsSchema = z.object({
  clinicId: uuidSchema,
  vitalsId: uuidSchema,
});

export const startVisitSchema = z.object({
  clinicId: uuidSchema,
  patientId: uuidSchema,
  visitType: z.enum(VISIT_TYPES, "errors.required"),
  queueEntryId: optionalUuid,
});

export const NOTE_SECTION_MAX = 10_000;

export const saveNoteSchema = z.object({
  clinicId: uuidSchema,
  visitId: uuidSchema,
  lock: z.boolean(),
});

export const diagnosisSchema = z.object({
  clinicId: uuidSchema,
  visitId: uuidSchema,
  description: requiredText(300),
  icd10Code: optionalText(10),
  isPrimary: z.boolean(),
});

export const removeDiagnosisSchema = z.object({
  clinicId: uuidSchema,
  visitId: uuidSchema,
  diagnosisId: uuidSchema,
});

export const addendumSchema = z.object({
  clinicId: uuidSchema,
  visitId: uuidSchema,
  body: requiredText(5000),
});

export const templateSchema = z.object({
  clinicId: uuidSchema,
  visitType: z.enum(VISIT_TYPES),
  headings: z.string().max(2000, "errors.tooLong"),
});
