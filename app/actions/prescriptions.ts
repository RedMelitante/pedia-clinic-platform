"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { recordAudit } from "@/lib/audit";
import { requireClinic } from "@/lib/auth";
import { calculateDose } from "@/lib/clinical/dosing";
import { loadDosingRules } from "@/lib/clinical/dosing-data";
import { ageInDays } from "@/lib/clinical/growth";
import { log } from "@/lib/log";
import { can } from "@/lib/roles";
import { manilaIsoDate } from "@/lib/time";
import { fieldErrors, type FormState } from "@/lib/validation/common";
import {
  addItemSchema,
  favouriteRefSchema,
  finalizeSchema,
  itemRefSchema,
  newPrescriptionSchema,
  prescriptionRefSchema,
} from "@/lib/validation/prescription";

const text = (formData: FormData, key: string) => String(formData.get(key) ?? "");
const rxPath = (clinicId: string, patientId: string, id: string) =>
  `/c/${clinicId}/patients/${patientId}/prescriptions/${id}`;
const ref = (formData: FormData) => ({
  clinicId: formData.get("clinicId"),
  patientId: formData.get("patientId"),
  prescriptionId: formData.get("prescriptionId"),
});

export async function createPrescription(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = newPrescriptionSchema.safeParse({
    clinicId: formData.get("clinicId"),
    patientId: formData.get("patientId"),
  });
  if (!parsed.success) return { error: "errors.invalid" };
  const input = parsed.data;

  const { supabase, member } = await requireClinic(input.clinicId);
  if (!can.writeClinicalNotes(member.roles)) return { error: "errors.notAllowed" };

  const [{ data: openVisit }, { data: lastWeight }] = await Promise.all([
    supabase
      .from("visits")
      .select("id")
      .eq("clinic_id", input.clinicId)
      .eq("patient_id", input.patientId)
      .eq("status", "open")
      .is("deleted_at", null)
      .maybeSingle(),
    supabase
      .from("vitals")
      .select("weight_g")
      .eq("clinic_id", input.clinicId)
      .eq("patient_id", input.patientId)
      .is("deleted_at", null)
      .not("weight_g", "is", null)
      .order("measured_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const { data, error } = await supabase
    .from("prescriptions")
    .insert({
      clinic_id: input.clinicId,
      patient_id: input.patientId,
      visit_id: openVisit?.id ?? null,
      weight_used_g: lastWeight?.weight_g ?? null,
    })
    .select("id")
    .single();
  if (error) {
    log.error("prescription.create_failed", error, {
      clinicId: input.clinicId,
      patientId: input.patientId,
      code: error.code,
    });
    return { error: "errors.generic" };
  }
  await recordAudit(supabase, {
    clinicId: input.clinicId,
    action: "create",
    entity: "prescriptions",
    entityId: data.id,
  });
  redirect(rxPath(input.clinicId, input.patientId, data.id));
}

export async function addPrescriptionItem(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = addItemSchema.safeParse({
    ...ref(formData),
    genericName: text(formData, "genericName"),
    brandName: text(formData, "brandName"),
    strength: text(formData, "strength"),
    form: text(formData, "form"),
    dose: text(formData, "dose"),
    frequency: text(formData, "frequency"),
    duration: text(formData, "duration"),
    quantity: text(formData, "quantity"),
    instructions: text(formData, "instructions"),
    isDangerousDrug: formData.get("isDangerousDrug") === "on",
    saveFavourite: formData.get("saveFavourite") === "on",
    doseRuleId: text(formData, "doseRuleId"),
    dosesPerDay: text(formData, "dosesPerDay"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const input = parsed.data;

  const { supabase, member } = await requireClinic(input.clinicId);
  if (!can.writeClinicalNotes(member.roles)) return { error: "errors.notAllowed" };

  const { data: rx } = await supabase
    .from("prescriptions")
    .select("id, weight_used_g, status, patients(dob)")
    .eq("id", input.prescriptionId)
    .eq("clinic_id", input.clinicId)
    .eq("patient_id", input.patientId)
    .maybeSingle();
  if (!rx) return { error: "errors.generic" };
  if (rx.status !== "draft") return { error: "errors.prescriptionFinal" };

  // If the doctor used the dose helper, the working is recomputed here from
  // the signed-off rule and stored with the item. Nothing is taken from the browser.
  let doseCalc = null;
  if (input.doseRuleId && input.dosesPerDay && rx.weight_used_g && rx.patients) {
    const rules = await loadDosingRules();
    const rule = rules.available
      ? rules.rules.find((item) => item.id === input.doseRuleId)
      : undefined;
    if (rule && rules.available) {
      const result = calculateDose(rule, {
        weightKg: rx.weight_used_g / 1000,
        dosesPerDay: input.dosesPerDay,
        ageDays: ageInDays(rx.patients.dob, manilaIsoDate(new Date())),
      });
      if (!("refused" in result)) doseCalc = { ...result, rulesVersion: rules.version };
    }
  }

  const { count } = await supabase
    .from("prescription_items")
    .select("id", { count: "exact", head: true })
    .eq("prescription_id", input.prescriptionId);

  const item = {
    generic_name: input.genericName,
    brand_name: input.brandName ?? null,
    strength: input.strength ?? null,
    form: input.form ?? null,
    dose: input.dose ?? null,
    frequency: input.frequency ?? null,
    duration: input.duration ?? null,
    quantity: input.quantity ?? null,
    instructions: input.instructions ?? null,
    is_dangerous_drug: input.isDangerousDrug,
  };
  const { data, error } = await supabase
    .from("prescription_items")
    .insert({
      clinic_id: input.clinicId,
      prescription_id: input.prescriptionId,
      position: (count ?? 0) + 1,
      dose_calc: doseCalc,
      ...item,
    })
    .select("id")
    .single();
  if (error) {
    if (error.code === "42501") return { error: "errors.prescriptionFinal" };
    log.error("prescription.item_failed", error, {
      clinicId: input.clinicId,
      prescriptionId: input.prescriptionId,
      code: error.code,
    });
    return { error: "errors.generic" };
  }
  if (input.saveFavourite) {
    const { error: favouriteError } = await supabase
      .from("prescription_favourites")
      .insert({ clinic_id: input.clinicId, ...item });
    if (favouriteError)
      log.warn("prescription.favourite_failed", {
        clinicId: input.clinicId,
        code: favouriteError.code,
      });
  }
  await recordAudit(supabase, {
    clinicId: input.clinicId,
    action: "create",
    entity: "prescription_items",
    entityId: data.id,
    metadata: { prescriptionId: input.prescriptionId },
  });
  revalidatePath(rxPath(input.clinicId, input.patientId, input.prescriptionId));
  return {};
}

export async function addFromFavourite(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = favouriteRefSchema.safeParse({
    ...ref(formData),
    favouriteId: formData.get("favouriteId"),
  });
  if (!parsed.success) return { error: "errors.invalid" };
  const input = parsed.data;

  const { supabase, member } = await requireClinic(input.clinicId);
  if (!can.writeClinicalNotes(member.roles)) return { error: "errors.notAllowed" };

  const { data: favourite } = await supabase
    .from("prescription_favourites")
    .select(
      "generic_name, brand_name, strength, form, dose, frequency, duration, quantity, instructions, is_dangerous_drug",
    )
    .eq("id", input.favouriteId)
    .eq("clinic_id", input.clinicId)
    .is("deleted_at", null)
    .maybeSingle();
  if (!favourite) return { error: "errors.generic" };

  const { count } = await supabase
    .from("prescription_items")
    .select("id", { count: "exact", head: true })
    .eq("prescription_id", input.prescriptionId);
  const { data, error } = await supabase
    .from("prescription_items")
    .insert({
      clinic_id: input.clinicId,
      prescription_id: input.prescriptionId,
      position: (count ?? 0) + 1,
      ...favourite,
    })
    .select("id")
    .single();
  if (error) {
    if (error.code === "42501") return { error: "errors.prescriptionFinal" };
    log.error("prescription.item_failed", error, {
      clinicId: input.clinicId,
      prescriptionId: input.prescriptionId,
      code: error.code,
    });
    return { error: "errors.generic" };
  }
  await recordAudit(supabase, {
    clinicId: input.clinicId,
    action: "create",
    entity: "prescription_items",
    entityId: data.id,
    metadata: { prescriptionId: input.prescriptionId },
  });
  revalidatePath(rxPath(input.clinicId, input.patientId, input.prescriptionId));
  return {};
}

export async function removeFavourite(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = favouriteRefSchema.safeParse({
    ...ref(formData),
    favouriteId: formData.get("favouriteId"),
  });
  if (!parsed.success) return { error: "errors.invalid" };
  const input = parsed.data;
  const { supabase, member } = await requireClinic(input.clinicId);
  if (!can.writeClinicalNotes(member.roles)) return { error: "errors.notAllowed" };

  const { error } = await supabase
    .from("prescription_favourites")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", input.favouriteId)
    .eq("clinic_id", input.clinicId);
  if (error) return { error: "errors.generic" };
  revalidatePath(rxPath(input.clinicId, input.patientId, input.prescriptionId));
  return {};
}

export async function removePrescriptionItem(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = itemRefSchema.safeParse({
    ...ref(formData),
    itemId: formData.get("itemId"),
  });
  if (!parsed.success) return { error: "errors.invalid" };
  const input = parsed.data;

  const { supabase, member } = await requireClinic(input.clinicId);
  if (!can.writeClinicalNotes(member.roles)) return { error: "errors.notAllowed" };

  const { data, error } = await supabase
    .from("prescription_items")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", input.itemId)
    .eq("prescription_id", input.prescriptionId)
    .eq("clinic_id", input.clinicId)
    .is("deleted_at", null)
    .select("id")
    .maybeSingle();
  if (error || !data) {
    if (error?.code === "42501") return { error: "errors.prescriptionFinal" };
    return { error: "errors.generic" };
  }
  await recordAudit(supabase, {
    clinicId: input.clinicId,
    action: "delete",
    entity: "prescription_items",
    entityId: input.itemId,
    metadata: { prescriptionId: input.prescriptionId },
  });
  revalidatePath(rxPath(input.clinicId, input.patientId, input.prescriptionId));
  return {};
}

async function setStatus(
  formData: FormData,
  status: "final" | "void",
  requireConfirm: boolean,
): Promise<FormState> {
  const parsed = (requireConfirm ? finalizeSchema : prescriptionRefSchema).safeParse({
    ...ref(formData),
    confirm: formData.get("confirm") === "on",
  });
  if (!parsed.success) return { error: "errors.confirmRequired" };
  const input = parsed.data;

  const { supabase, member } = await requireClinic(input.clinicId);
  if (!can.writeClinicalNotes(member.roles)) return { error: "errors.notAllowed" };

  const { data, error } = await supabase
    .from("prescriptions")
    .update({ status })
    .eq("id", input.prescriptionId)
    .eq("clinic_id", input.clinicId)
    .eq("patient_id", input.patientId)
    .eq("status", status === "final" ? "draft" : "final")
    .select("id")
    .maybeSingle();
  if (error || !data) {
    if (error?.code === "23514")
      return {
        error: error.message.includes("PRC")
          ? "errors.prcMissing"
          : "errors.prescriptionEmpty",
      };
    if (error?.code === "42501") return { error: "errors.prescriptionNotYours" };
    log.error("prescription.status_failed", error, {
      clinicId: input.clinicId,
      prescriptionId: input.prescriptionId,
      code: error?.code ?? "not_found",
    });
    return { error: "errors.generic" };
  }
  await recordAudit(supabase, {
    clinicId: input.clinicId,
    action: "update",
    entity: "prescriptions",
    entityId: input.prescriptionId,
    metadata: { status },
  });
  revalidatePath(`/c/${input.clinicId}/patients/${input.patientId}`, "layout");
  return {};
}

export async function finalizePrescription(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return setStatus(formData, "final", true);
}

export async function voidPrescription(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return setStatus(formData, "void", true);
}
