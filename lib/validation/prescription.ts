import { z } from "zod";

import { optionalText, requiredText, uuidSchema } from "@/lib/validation/common";

export const newPrescriptionSchema = z.object({
  clinicId: uuidSchema,
  patientId: uuidSchema,
});

export const prescriptionRefSchema = z.object({
  clinicId: uuidSchema,
  patientId: uuidSchema,
  prescriptionId: uuidSchema,
});

export const itemFields = {
  genericName: requiredText(160),
  brandName: optionalText(160),
  strength: optionalText(80),
  form: optionalText(80),
  dose: optionalText(120),
  frequency: optionalText(120),
  duration: optionalText(120),
  quantity: optionalText(80),
  instructions: optionalText(500),
  isDangerousDrug: z.boolean(),
};

export const addItemSchema = prescriptionRefSchema.extend({
  ...itemFields,
  saveFavourite: z.boolean(),
  doseRuleId: optionalText(60),
  dosesPerDay: z
    .string()
    .trim()
    .transform((value) => (value === "" ? undefined : Number(value)))
    .refine((value) => value === undefined || (Number.isInteger(value) && value > 0), {
      message: "errors.invalid",
    }),
});

export const itemRefSchema = prescriptionRefSchema.extend({ itemId: uuidSchema });
export const favouriteRefSchema = prescriptionRefSchema.extend({
  favouriteId: uuidSchema,
});

export const finalizeSchema = prescriptionRefSchema.extend({
  confirm: z.literal(true, "errors.confirmRequired"),
});
