"use server";

import { z } from "zod";

import { recordAudit } from "@/lib/audit";
import { requireClinic } from "@/lib/auth";
import { uuidSchema } from "@/lib/validation/common";

const PRINTABLE = [
  "growth_chart",
  "vaccine_record",
  "prescriptions",
  "documents",
] as const;
const schema = z.object({
  clinicId: uuidSchema,
  entity: z.enum(PRINTABLE),
  entityId: uuidSchema,
});

/** Audit a print of a patient document (CLAUDE.md rule 3). */
export async function auditPrint(
  clinicId: string,
  entity: (typeof PRINTABLE)[number],
  entityId: string,
): Promise<void> {
  const input = schema.parse({ clinicId, entity, entityId });
  const { supabase } = await requireClinic(input.clinicId);
  await recordAudit(supabase, {
    clinicId: input.clinicId,
    action: "print",
    entity: input.entity,
    entityId: input.entityId,
  });
}
