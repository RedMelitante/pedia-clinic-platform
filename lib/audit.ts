import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/db/types";
import { log } from "@/lib/log";

export type AuditAction = "create" | "update" | "delete" | "view" | "print" | "export";

export type AuditEntry = {
  clinicId: string;
  action: AuditAction;
  /** Table name, e.g. "patients". */
  entity: string;
  entityId?: string;
  /** IDs and machine codes only. Never names, dates of birth, notes or other patient text. */
  metadata?: Record<string, string | number | boolean | null>;
};

/**
 * Write one row to the append-only audit log as the signed-in user
 * (CLAUDE.md rule 3). Throws if the row cannot be written, so a clinical
 * action is never completed without its audit record.
 */
export async function recordAudit(
  supabase: SupabaseClient<Database>,
  entry: AuditEntry,
): Promise<void> {
  const { error } = await supabase.from("audit_log").insert({
    clinic_id: entry.clinicId,
    action: entry.action,
    entity: entry.entity,
    entity_id: entry.entityId ?? null,
    metadata: entry.metadata ?? {},
  });
  if (error) {
    log.error("audit.write_failed", error, {
      clinicId: entry.clinicId,
      action: entry.action,
      entity: entry.entity,
      code: error.code,
    });
    throw new Error("Audit log write failed");
  }
}
