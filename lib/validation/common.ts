import { z } from "zod";

import type { StringKey } from "@/lib/i18n";

/** Result of a server action, shown by `components/action-form.tsx`. */
export type FormState = {
  error?: StringKey;
  fieldErrors?: Record<string, StringKey>;
  success?: StringKey;
  /** Extra value to show after success, e.g. a one-time invite link. */
  detail?: string;
};

export const emptyFormState: FormState = {};

export const uuidSchema = z.uuid();

/** Trimmed text; empty strings become undefined. */
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, "errors.tooLong")
    .transform((value) => (value === "" ? undefined : value))
    .optional();

export const requiredText = (max: number) =>
  z.string().trim().min(1, "errors.required").max(max, "errors.tooLong");

/** Turn a ZodError into per-field i18n keys (schemas use i18n keys as messages). */
export function fieldErrors(error: z.ZodError): Record<string, StringKey> {
  const result: Record<string, StringKey> = {};
  for (const issue of error.issues) {
    const field = String(issue.path[0] ?? "form");
    if (!(field in result)) {
      result[field] = issue.message.startsWith("errors.")
        ? (issue.message as StringKey)
        : "errors.invalid";
    }
  }
  return result;
}

/** Only allow in-app redirect targets such as `/invite/abc`. */
export function safeNextPath(value: unknown, fallback = "/clinics"): string {
  if (typeof value !== "string") return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\"))
    return fallback;
  return value;
}
