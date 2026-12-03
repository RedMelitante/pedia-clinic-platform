import { z } from "zod";

import { optionalText, requiredText } from "./common";

export const CLINIC_ROLES = ["owner", "doctor", "secretary"] as const;
export type ClinicRole = (typeof CLINIC_ROLES)[number];

const roles = z
  .array(z.enum(CLINIC_ROLES))
  .min(1, "errors.roleRequired")
  .transform((list) => [...new Set(list)]);

export const createClinicSchema = z.object({
  name: requiredText(120),
  displayName: requiredText(120),
  isDoctor: z.boolean(),
  address: optionalText(300),
  phone: optionalText(40),
});

export const updateClinicSchema = z.object({
  clinicId: z.uuid(),
  name: requiredText(120),
  address: optionalText(300),
  phone: optionalText(40),
});

export const inviteSchema = z.object({
  clinicId: z.uuid(),
  email: z.string().trim().toLowerCase().pipe(z.email("errors.email")),
  roles,
});

export const updateMemberSchema = z.object({
  clinicId: z.uuid(),
  memberId: z.uuid(),
  roles,
  status: z.enum(["active", "removed"]),
});

export const revokeInviteSchema = z.object({
  clinicId: z.uuid(),
  inviteId: z.uuid(),
});

export const acceptInviteSchema = z.object({
  token: z.string().regex(/^[0-9a-f]{64}$/, "errors.invalid"),
  displayName: requiredText(120),
});

export const doctorProfileSchema = z.object({
  fullName: requiredText(160),
  specialty: optionalText(120),
  prcNo: optionalText(40),
  ptrNo: optionalText(40),
  s2No: optionalText(40),
});

export const SIGNATURE_MAX_BYTES = 512 * 1024;
export const SIGNATURE_TYPES = ["image/png", "image/jpeg"] as const;
