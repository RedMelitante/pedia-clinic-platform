import { z } from "zod";

import { CERTIFICATE_TYPES } from "@/lib/certificates";
import { requiredText, uuidSchema } from "@/lib/validation/common";

export const issueCertificateSchema = z.object({
  clinicId: uuidSchema,
  patientId: uuidSchema,
  type: z.enum(CERTIFICATE_TYPES),
  body: requiredText(10_000),
});

export const certificateTemplateSchema = z.object({
  clinicId: uuidSchema,
  type: z.enum(CERTIFICATE_TYPES),
  body: requiredText(5000),
});

export const ATTACHMENT_TYPES = ["application/pdf", "image/png", "image/jpeg"] as const;
export const ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;

export const uploadAttachmentSchema = z.object({
  clinicId: uuidSchema,
  patientId: uuidSchema,
  title: requiredText(160),
});

export const documentRefSchema = z.object({
  clinicId: uuidSchema,
  patientId: uuidSchema,
  documentId: uuidSchema,
});

/** A safe file name for storage: letters, digits, dot, dash and underscore only. */
export function safeFileName(name: string): string {
  const cleaned = name
    .normalize("NFKD")
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(-80);
  return cleaned === "" || cleaned.startsWith(".") ? `file${cleaned}` : cleaned;
}
