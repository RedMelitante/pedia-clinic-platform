"use server";

import { revalidatePath } from "next/cache";

import { recordAudit } from "@/lib/audit";
import { requireClinic } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { IMPORT_MAX_BYTES, parsePatientsCsv } from "@/lib/import/patients-csv";
import { log } from "@/lib/log";
import { can } from "@/lib/roles";
import { manilaIsoDate } from "@/lib/time";
import { uuidSchema, type FormState } from "@/lib/validation/common";

const MAX_PROBLEMS_SHOWN = 30;

/** Import a clinic's patient list. Nothing is saved unless every row is valid. */
export async function importPatients(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const clinicId = uuidSchema.safeParse(formData.get("clinicId"));
  if (!clinicId.success) return { error: "errors.invalid" };
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0)
    return { fieldErrors: { file: "errors.required" } };
  if (file.size > IMPORT_MAX_BYTES)
    return { fieldErrors: { file: "import.errors.tooLarge" } };

  const { supabase, member } = await requireClinic(clinicId.data);
  if (!can.recordVitals(member.roles)) return { error: "errors.notAllowed" };

  const { rows, problems } = parsePatientsCsv(
    await file.text(),
    manilaIsoDate(new Date()),
  );
  if (problems.length > 0) {
    // Shown to the person importing only; never logged.
    const lines = problems.slice(0, MAX_PROBLEMS_SHOWN).map((problem) =>
      problem.line === 0
        ? t(problem.message)
        : t("import.problemLine", {
            line: problem.line,
            column: problem.column ?? "",
            message: t(problem.message),
          }),
    );
    if (problems.length > MAX_PROBLEMS_SHOWN)
      lines.push(
        t("import.moreProblems", { count: problems.length - MAX_PROBLEMS_SHOWN }),
      );
    return { error: "import.errors.notImported", detail: lines.join("\n") };
  }

  const { data, error } = await supabase.rpc("import_patients", {
    p_clinic_id: clinicId.data,
    p_rows: rows,
  });
  if (error) {
    log.error("import.patients_failed", error, {
      clinicId: clinicId.data,
      code: error.code,
    });
    return { error: "import.errors.failed" };
  }
  const result = data as { imported: number; skipped: number };
  await recordAudit(supabase, {
    clinicId: clinicId.data,
    action: "create",
    entity: "patient_import",
    metadata: { imported: result.imported, skipped: result.skipped },
  });
  revalidatePath(`/c/${clinicId.data}/patients`);
  return {
    success: "import.done",
    detail: t("import.doneDetail", {
      imported: result.imported,
      skipped: result.skipped,
    }),
  };
}
