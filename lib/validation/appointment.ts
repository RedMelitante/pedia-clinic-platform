import { z } from "zod";

import { isIsoDate } from "@/lib/time";
import { optionalText, uuidSchema } from "@/lib/validation/common";

export const VISIT_TYPES = ["well_child", "sick", "vaccine_only", "follow_up"] as const;
export type VisitType = (typeof VISIT_TYPES)[number];

export const DURATIONS = [10, 15, 20, 30, 45, 60] as const;
export const DEFAULT_DURATION = 15;

export const QUEUE_STATUSES = [
  "waiting",
  "with_doctor",
  "billing",
  "finished",
  "cancelled",
] as const;
export type QueueStatus = (typeof QUEUE_STATUSES)[number];

const visitType = z.enum(VISIT_TYPES, "errors.required");
const optionalUuid = z
  .union([uuidSchema, z.literal("")])
  .optional()
  .transform((value) => (value ? value : undefined));

export const bookAppointmentSchema = z.object({
  clinicId: uuidSchema,
  doctorId: z.uuid("errors.required"),
  patientIds: z.array(uuidSchema).min(1, "errors.pickPatient").max(10, "errors.invalid"),
  date: z.string().refine(isIsoDate, "errors.date"),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "errors.time"),
  durationMinutes: z.coerce
    .number("errors.number")
    .int("errors.number")
    .min(5, "errors.outOfRange")
    .max(240, "errors.outOfRange"),
  visitType,
  notes: optionalText(500),
});

export const appointmentStatusSchema = z.object({
  clinicId: uuidSchema,
  appointmentId: uuidSchema,
  status: z.enum(["cancelled", "no_show"]),
});

export const addToQueueSchema = z.object({
  clinicId: uuidSchema,
  patientId: uuidSchema,
  visitType,
  doctorId: optionalUuid,
  appointmentId: optionalUuid,
});

export const queueStatusSchema = z.object({
  clinicId: uuidSchema,
  entryId: uuidSchema,
  status: z.enum(QUEUE_STATUSES),
});

export const callNextSchema = z.object({ clinicId: uuidSchema });
