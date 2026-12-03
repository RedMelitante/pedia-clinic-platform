import { z } from "zod";

export const MIN_PASSWORD_LENGTH = 10;

const email = z.string().trim().toLowerCase().pipe(z.email("errors.email"));

export const signInSchema = z.object({
  email,
  password: z.string().min(1, "errors.required"),
});

export const signUpSchema = z.object({
  email,
  password: z
    .string()
    .min(MIN_PASSWORD_LENGTH, "errors.passwordTooShort")
    .max(72, "errors.tooLong"),
});

export const totpCodeSchema = z.object({
  factorId: z.uuid(),
  code: z
    .string()
    .transform((value) => value.replace(/\s/g, ""))
    .pipe(z.string().regex(/^\d{6}$/, "errors.totpFormat")),
});
