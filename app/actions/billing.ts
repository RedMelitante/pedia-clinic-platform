"use server";

import { revalidatePath } from "next/cache";

import { recordAudit } from "@/lib/audit";
import { requireClinic } from "@/lib/auth";
import { log } from "@/lib/log";
import { parsePesos } from "@/lib/money";
import { can } from "@/lib/roles";
import { manilaIsoDate } from "@/lib/time";
import {
  chargeSchema,
  hmoRefSchema,
  hmoSchema,
  paymentSchema,
  priceItemSchema,
  reminderRuleSchema,
  updatePriceItemSchema,
  voidSchema,
} from "@/lib/validation/billing";
import { fieldErrors, type FormState } from "@/lib/validation/common";

const text = (formData: FormData, key: string) => String(formData.get(key) ?? "");
const settingsPath = (clinicId: string) => `/c/${clinicId}/settings/billing`;
const billingPath = (clinicId: string, patientId: string) =>
  `/c/${clinicId}/patients/${patientId}`;

// ---------------------------------------------------------------------------
// Price list and HMO list
// ---------------------------------------------------------------------------
export async function addPriceItem(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = priceItemSchema.safeParse({
    clinicId: formData.get("clinicId"),
    name: text(formData, "name"),
    category: formData.get("category"),
    price: text(formData, "price"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const input = parsed.data;

  const { supabase, member } = await requireClinic(input.clinicId);
  if (!can.manageClinic(member.roles)) return { error: "errors.notAllowed" };

  const { data, error } = await supabase
    .from("price_items")
    .insert({
      clinic_id: input.clinicId,
      name: input.name,
      category: input.category,
      price_centavos: input.price,
    })
    .select("id")
    .single();
  if (error) {
    log.error("billing.price_add_failed", error, {
      clinicId: input.clinicId,
      code: error.code,
    });
    return { error: "errors.generic" };
  }
  await recordAudit(supabase, {
    clinicId: input.clinicId,
    action: "create",
    entity: "price_items",
    entityId: data.id,
  });
  revalidatePath(settingsPath(input.clinicId));
  return { success: "billing.priceSaved" };
}

export async function updatePriceItem(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = updatePriceItemSchema.safeParse({
    clinicId: formData.get("clinicId"),
    priceItemId: formData.get("priceItemId"),
    name: text(formData, "name"),
    category: formData.get("category"),
    price: text(formData, "price"),
    active: formData.get("active") === "on",
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const input = parsed.data;

  const { supabase, member } = await requireClinic(input.clinicId);
  if (!can.manageClinic(member.roles)) return { error: "errors.notAllowed" };

  const { data, error } = await supabase
    .from("price_items")
    .update({
      name: input.name,
      category: input.category,
      price_centavos: input.price,
      active: input.active,
    })
    .eq("id", input.priceItemId)
    .eq("clinic_id", input.clinicId)
    .is("deleted_at", null)
    .select("id")
    .maybeSingle();
  if (error || !data) {
    log.error("billing.price_update_failed", error, {
      clinicId: input.clinicId,
      code: error?.code ?? "not_found",
    });
    return { error: "errors.generic" };
  }
  await recordAudit(supabase, {
    clinicId: input.clinicId,
    action: "update",
    entity: "price_items",
    entityId: input.priceItemId,
  });
  revalidatePath(settingsPath(input.clinicId));
  return { success: "billing.priceSaved" };
}

export async function addHmo(_state: FormState, formData: FormData): Promise<FormState> {
  const parsed = hmoSchema.safeParse({
    clinicId: formData.get("clinicId"),
    name: text(formData, "name"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const input = parsed.data;

  const { supabase, member } = await requireClinic(input.clinicId);
  if (!can.manageHmos(member.roles)) return { error: "errors.notAllowed" };

  const { data, error } = await supabase
    .from("hmos")
    .insert({ clinic_id: input.clinicId, name: input.name })
    .select("id")
    .single();
  if (error) {
    if (error.code === "23505") return { fieldErrors: { name: "errors.hmoDuplicate" } };
    log.error("billing.hmo_add_failed", error, {
      clinicId: input.clinicId,
      code: error.code,
    });
    return { error: "errors.generic" };
  }
  await recordAudit(supabase, {
    clinicId: input.clinicId,
    action: "create",
    entity: "hmos",
    entityId: data.id,
  });
  revalidatePath(settingsPath(input.clinicId));
  return { success: "billing.hmoSaved" };
}

/** Take an HMO off the list. Past payments keep the name they were paid under. */
export async function removeHmo(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = hmoRefSchema.safeParse({
    clinicId: formData.get("clinicId"),
    hmoId: formData.get("hmoId"),
  });
  if (!parsed.success) return { error: "errors.invalid" };
  const input = parsed.data;

  const { supabase, member } = await requireClinic(input.clinicId);
  if (!can.manageHmos(member.roles)) return { error: "errors.notAllowed" };

  const { data, error } = await supabase
    .from("hmos")
    .update({ deleted_at: new Date().toISOString(), active: false })
    .eq("id", input.hmoId)
    .eq("clinic_id", input.clinicId)
    .is("deleted_at", null)
    .select("id")
    .maybeSingle();
  if (error || !data) return { error: "errors.generic" };
  await recordAudit(supabase, {
    clinicId: input.clinicId,
    action: "delete",
    entity: "hmos",
    entityId: input.hmoId,
  });
  revalidatePath(settingsPath(input.clinicId));
  return {};
}

// ---------------------------------------------------------------------------
// Charges and payments
// ---------------------------------------------------------------------------
export async function addCharge(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = chargeSchema.safeParse({
    clinicId: formData.get("clinicId"),
    patientId: formData.get("patientId"),
    priceItemId: text(formData, "priceItemId"),
    description: text(formData, "description"),
    amount: text(formData, "amount"),
    quantity: text(formData, "quantity"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const input = parsed.data;

  const { supabase, member } = await requireClinic(input.clinicId);
  if (!can.manageBilling(member.roles)) return { error: "errors.notAllowed" };

  let description = input.description ?? "";
  let unit = parsePesos(input.amount) ?? 0;
  if (input.priceItemId) {
    // The name and price come from the clinic's list, not from the browser.
    const { data: item } = await supabase
      .from("price_items")
      .select("name, price_centavos")
      .eq("id", input.priceItemId)
      .eq("clinic_id", input.clinicId)
      .eq("active", true)
      .is("deleted_at", null)
      .maybeSingle();
    if (!item) return { fieldErrors: { priceItemId: "errors.priceItemGone" } };
    description = item.name;
    unit = item.price_centavos;
  }

  const { data: openVisit } = await supabase
    .from("visits")
    .select("id")
    .eq("clinic_id", input.clinicId)
    .eq("patient_id", input.patientId)
    .eq("status", "open")
    .is("deleted_at", null)
    .maybeSingle();

  const { data, error } = await supabase
    .from("charges")
    .insert({
      clinic_id: input.clinicId,
      patient_id: input.patientId,
      visit_id: openVisit?.id ?? null,
      price_item_id: input.priceItemId ?? null,
      description,
      quantity: input.quantity,
      unit_centavos: unit,
      billed_on: manilaIsoDate(new Date()),
    })
    .select("id")
    .single();
  if (error) {
    log.error("billing.charge_failed", error, {
      clinicId: input.clinicId,
      patientId: input.patientId,
      code: error.code,
    });
    return { error: "errors.generic" };
  }
  await recordAudit(supabase, {
    clinicId: input.clinicId,
    action: "create",
    entity: "charges",
    entityId: data.id,
  });
  revalidatePath(billingPath(input.clinicId, input.patientId), "layout");
  return { success: "billing.chargeSaved" };
}

export async function addPayment(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = paymentSchema.safeParse({
    clinicId: formData.get("clinicId"),
    patientId: formData.get("patientId"),
    method: formData.get("method"),
    amount: text(formData, "amount"),
    reference: text(formData, "reference"),
    hmoId: text(formData, "hmoId"),
    hmoCardNo: text(formData, "hmoCardNo"),
    hmoLoaNo: text(formData, "hmoLoaNo"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const input = parsed.data;

  const { supabase, member } = await requireClinic(input.clinicId);
  if (!can.manageBilling(member.roles)) return { error: "errors.notAllowed" };

  let hmoName: string | null = null;
  if (input.method === "hmo") {
    const { data: hmo } = await supabase
      .from("hmos")
      .select("name")
      .eq("id", input.hmoId!)
      .eq("clinic_id", input.clinicId)
      .is("deleted_at", null)
      .maybeSingle();
    if (!hmo) return { fieldErrors: { hmoId: "errors.hmoRequired" } };
    hmoName = hmo.name;
  }
  const isHmo = input.method === "hmo";

  const { data, error } = await supabase
    .from("payments")
    .insert({
      clinic_id: input.clinicId,
      patient_id: input.patientId,
      method: input.method,
      amount_centavos: input.amount,
      reference: input.reference ?? null,
      hmo_id: isHmo ? input.hmoId! : null,
      hmo_name: hmoName,
      hmo_card_no: isHmo ? (input.hmoCardNo ?? null) : null,
      hmo_loa_no: isHmo ? (input.hmoLoaNo ?? null) : null,
      paid_on: manilaIsoDate(new Date()),
    })
    .select("id")
    .single();
  if (error) {
    log.error("billing.payment_failed", error, {
      clinicId: input.clinicId,
      patientId: input.patientId,
      code: error.code,
    });
    return { error: "errors.generic" };
  }
  await recordAudit(supabase, {
    clinicId: input.clinicId,
    action: "create",
    entity: "payments",
    entityId: data.id,
    metadata: { method: input.method },
  });
  revalidatePath(billingPath(input.clinicId, input.patientId), "layout");
  return { success: "billing.paymentSaved" };
}

async function voidEntry(
  table: "charges" | "payments",
  formData: FormData,
): Promise<FormState> {
  const parsed = voidSchema.safeParse({
    clinicId: formData.get("clinicId"),
    patientId: formData.get("patientId"),
    entryId: formData.get("entryId"),
    reason: text(formData, "reason"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const input = parsed.data;

  const { supabase, member } = await requireClinic(input.clinicId);
  if (!can.manageBilling(member.roles)) return { error: "errors.notAllowed" };

  const { data, error } = await supabase
    .from(table)
    .update({ deleted_at: new Date().toISOString(), void_reason: input.reason })
    .eq("id", input.entryId)
    .eq("clinic_id", input.clinicId)
    .eq("patient_id", input.patientId)
    .is("deleted_at", null)
    .select("id")
    .maybeSingle();
  if (error || !data) {
    log.error("billing.void_failed", error, {
      clinicId: input.clinicId,
      table,
      code: error?.code ?? "not_found",
    });
    return { error: "errors.generic" };
  }
  await recordAudit(supabase, {
    clinicId: input.clinicId,
    action: "delete",
    entity: table,
    entityId: input.entryId,
  });
  revalidatePath(billingPath(input.clinicId, input.patientId), "layout");
  return {};
}

export async function voidCharge(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return voidEntry("charges", formData);
}

export async function voidPayment(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return voidEntry("payments", formData);
}

// ---------------------------------------------------------------------------
// Reminder settings
// ---------------------------------------------------------------------------
export async function saveReminderRule(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = reminderRuleSchema.safeParse({
    clinicId: formData.get("clinicId"),
    kind: formData.get("kind"),
    enabled: formData.get("enabled") === "on",
    daysOffset: text(formData, "daysOffset"),
    templateText: text(formData, "templateText").replace(/\s+/g, " "),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const input = parsed.data;

  const { supabase, member } = await requireClinic(input.clinicId);
  if (!can.manageClinic(member.roles)) return { error: "errors.notAllowed" };

  const { data, error } = await supabase
    .from("reminder_rules")
    .upsert(
      {
        clinic_id: input.clinicId,
        kind: input.kind,
        enabled: input.enabled,
        days_offset: input.daysOffset,
        template_text: input.templateText,
      },
      { onConflict: "clinic_id,kind" },
    )
    .select("id")
    .single();
  if (error) {
    log.error("reminders.rule_failed", error, {
      clinicId: input.clinicId,
      code: error.code,
    });
    return { error: "errors.generic" };
  }
  await recordAudit(supabase, {
    clinicId: input.clinicId,
    action: "update",
    entity: "reminder_rules",
    entityId: data.id,
    metadata: { kind: input.kind, enabled: input.enabled },
  });
  revalidatePath(`/c/${input.clinicId}/settings/reminders`);
  return { success: "common.saved" };
}
