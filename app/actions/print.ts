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
  "sales_summary",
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
  // Prescriptions and certificates also keep the time they were first printed.
  if (input.entity === "prescriptions") {
    await supabase
      .from("prescriptions")
      .update({ printed_at: new Date().toISOString() })
      .eq("id", input.entityId)
      .eq("clinic_id", input.clinicId)
      .eq("status", "final")
      .is("printed_at", null);
  } else if (input.entity === "documents") {
    await supabase
      .from("documents")
      .update({ printed_at: new Date().toISOString() })
      .eq("id", input.entityId)
      .eq("clinic_id", input.clinicId)
      .is("printed_at", null);
  }
  await recordAudit(supabase, {
    clinicId: input.clinicId,
    action: "print",
    entity: input.entity,
    entityId: input.entityId,
  });
}
