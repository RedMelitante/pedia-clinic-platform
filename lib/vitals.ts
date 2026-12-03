import { t } from "@/lib/i18n";

export type VitalsRow = {
  id: string;
  measured_at: string;
  weight_g: number | null;
  length_cm: number | null;
  height_cm: number | null;
  head_circ_cm: number | null;
  temp_c: number | null;
  heart_rate: number | null;
  resp_rate: number | null;
  o2_sat: number | null;
};

export const VITALS_COLUMNS =
  "id, measured_at, weight_g, length_cm, height_cm, head_circ_cm, temp_c, heart_rate, resp_rate, o2_sat";

const number = new Intl.NumberFormat("en-PH", { maximumFractionDigits: 3 });

/** Grams as kilograms for display, e.g. 9800 -> "9.8". */
export function gramsToKgText(grams: number): string {
  return number.format(grams / 1000);
}

/** One vitals entry as short labelled values, in a fixed order. */
export function vitalsParts(row: VitalsRow): string[] {
  const parts: string[] = [];
  if (row.weight_g !== null)
    parts.push(t("vitals.shortWeight", { value: gramsToKgText(row.weight_g) }));
  if (row.length_cm !== null)
    parts.push(t("vitals.shortLength", { value: number.format(row.length_cm) }));
  if (row.height_cm !== null)
    parts.push(t("vitals.shortHeight", { value: number.format(row.height_cm) }));
  if (row.head_circ_cm !== null)
    parts.push(t("vitals.shortHeadCirc", { value: number.format(row.head_circ_cm) }));
  if (row.temp_c !== null)
    parts.push(t("vitals.shortTemp", { value: number.format(row.temp_c) }));
  if (row.heart_rate !== null)
    parts.push(t("vitals.shortHeartRate", { value: row.heart_rate }));
  if (row.resp_rate !== null)
    parts.push(t("vitals.shortRespRate", { value: row.resp_rate }));
  if (row.o2_sat !== null) parts.push(t("vitals.shortO2Sat", { value: row.o2_sat }));
  return parts;
}
