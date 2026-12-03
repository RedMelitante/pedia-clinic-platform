import { z } from "zod";

import { PAYMENT_METHODS, PRICE_CATEGORIES } from "@/lib/billing";
import { parsePesos } from "@/lib/money";
import { REMINDER_KINDS } from "@/lib/reminders/plan";
import { optionalText, requiredText, uuidSchema } from "@/lib/validation/common";

/** A peso amount as typed, turned into whole centavos. */
const pesos = z
  .string()
  .refine((value) => parsePesos(value) !== undefined, "errors.amount")
  .transform((value) => parsePesos(value)!);

const optionalUuid = z
  .string()
  .transform((value) => (value === "" ? undefined : value))
  .pipe(uuidSchema.optional());

const wholeNumber = (min: number, max: number, message: string) =>
  z
    .string()
    .trim()
    .refine((value) => /^\d{1,3}$/.test(value), message)
    .transform(Number)
    .refine((value) => value >= min && value <= max, message);

export const priceItemSchema = z.object({
  clinicId: uuidSchema,
  name: requiredText(120),
  category: z.enum(PRICE_CATEGORIES, "errors.required"),
  price: pesos,
});

export const updatePriceItemSchema = priceItemSchema.extend({
  priceItemId: uuidSchema,
  active: z.boolean(),
});

export const hmoSchema = z.object({ clinicId: uuidSchema, name: requiredText(120) });
export const hmoRefSchema = z.object({ clinicId: uuidSchema, hmoId: uuidSchema });

export const chargeSchema = z
  .object({
    clinicId: uuidSchema,
    patientId: uuidSchema,
    priceItemId: optionalUuid,
    description: optionalText(160),
    amount: z.string().trim(),
    quantity: wholeNumber(1, 999, "errors.quantity"),
  })
  .superRefine((value, ctx) => {
    if (value.priceItemId) return;
    if (!value.description && value.amount === "") {
      ctx.addIssue({
        code: "custom",
        path: ["priceItemId"],
        message: "errors.chargeNeedsItem",
      });
      return;
    }
    if (!value.description)
      ctx.addIssue({ code: "custom", path: ["description"], message: "errors.required" });
    if (parsePesos(value.amount) === undefined)
      ctx.addIssue({ code: "custom", path: ["amount"], message: "errors.amount" });
  });

export const paymentSchema = z
  .object({
    clinicId: uuidSchema,
    patientId: uuidSchema,
    method: z.enum(PAYMENT_METHODS, "errors.required"),
    amount: pesos.refine((value) => value > 0, "errors.amountZero"),
    reference: optionalText(80),
    hmoId: optionalUuid,
    hmoCardNo: optionalText(60),
    hmoLoaNo: optionalText(60),
  })
  .superRefine((value, ctx) => {
    if (value.method !== "hmo") return;
    if (!value.hmoId)
      ctx.addIssue({ code: "custom", path: ["hmoId"], message: "errors.hmoRequired" });
    if (!value.hmoLoaNo)
      ctx.addIssue({ code: "custom", path: ["hmoLoaNo"], message: "errors.loaRequired" });
  });

export const voidSchema = z.object({
  clinicId: uuidSchema,
  patientId: uuidSchema,
  entryId: uuidSchema,
  reason: requiredText(200),
});

export const reminderRuleSchema = z.object({
  clinicId: uuidSchema,
  kind: z
    .enum(REMINDER_KINDS as [string, ...string[]])
    .transform((value) => value as (typeof REMINDER_KINDS)[number]),
  enabled: z.boolean(),
  daysOffset: wholeNumber(0, 60, "errors.daysOffset"),
  templateText: requiredText(320),
});
