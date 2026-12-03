import { z } from "zod";

import { isIsoDate } from "@/lib/time";
import { optionalText, uuidSchema } from "@/lib/validation/common";

export const DOSE_SOURCES = [
  "clinic_stock",
  "brought_by_parent",
  "given_elsewhere",
] as const;
export type DoseSource = (typeof DOSE_SOURCES)[number];

const optionalDate = z
  .string()
  .trim()
  .refine((value) => value === "" || isIsoDate(value), "errors.date")
  .transform((value) => (value === "" ? undefined : value));

export const recordDoseSchema = z
  .object({
    clinicId: uuidSchema,
    patientId: uuidSchema,
    vaccineCode: optionalText(40),
    vaccineName: optionalText(120),
    doseLabel: optionalText(40),
    givenOn: z.string().refine(isIsoDate, "errors.date"),
    source: z.enum(DOSE_SOURCES, "errors.required"),
    isHistorical: z.boolean(),
    productName: optionalText(120),
    lotNo: optionalText(60),
    expiryDate: optionalDate,
    site: optionalText(60),
    route: optionalText(60),
    notes: optionalText(500),
  })
  .refine((value) => value.vaccineCode !== undefined || value.vaccineName !== undefined, {
    message: "errors.required",
    path: ["vaccineName"],
  })
  // A dose from the clinic's own stock was given here, so it is not a past record.
  .refine((value) => !(value.isHistorical && value.source === "clinic_stock"), {
    message: "errors.historicalSource",
    path: ["source"],
  });

export const doseActionSchema = z.object({
  clinicId: uuidSchema,
  patientId: uuidSchema,
  doseId: uuidSchema,
});
