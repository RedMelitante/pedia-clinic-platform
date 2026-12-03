/**
 * Weight-based dose helper (PRD 3.7). Pure arithmetic over a rule that
 * comes from signed-off files in `reference-data/dosing/`. No drug, dose
 * or limit is written in this file. The result is a suggestion with its
 * working shown; the doctor always decides the final dose.
 */
export type DosingRule = {
  id: string;
  genericName: string;
  /** What the rule is for, as worded in the source (shown to the doctor). */
  indication?: string;
  route?: string;
  /** Whether the mg/kg figures are for one dose or for the whole day. */
  basis: "per_dose" | "per_day";
  mgPerKgMin: number;
  mgPerKgMax: number;
  /** Allowed number of doses in a day. */
  dosesPerDay: number[];
  maxMgPerDose: number | null;
  maxMgPerDay: number | null;
  /** The rule does not apply below this age, or null for no lower limit. */
  minAgeDays: number | null;
  notes?: string;
};

export type DoseRange = { min: number; max: number };

export type DoseCalculation = {
  ruleId: string;
  weightKg: number;
  dosesPerDay: number;
  basis: DosingRule["basis"];
  mgPerKg: DoseRange;
  /** Straight from weight, before any maximum is applied. */
  uncapped: { perDose: DoseRange; perDay: DoseRange };
  perDose: DoseRange;
  perDay: DoseRange;
  /** Which maximums reduced the result, if any. */
  cappedBy: ("maxMgPerDose" | "maxMgPerDay")[];
};

export type DoseRefusal = "bad_weight" | "doses_per_day_not_allowed" | "below_min_age";

const round = (value: number) => Math.round(value * 100) / 100;

/** Work out the mg range for one dose and for one day, with the steps kept. */
export function calculateDose(
  rule: DosingRule,
  input: { weightKg: number; dosesPerDay: number; ageDays: number },
): DoseCalculation | { refused: DoseRefusal } {
  const { weightKg, dosesPerDay, ageDays } = input;
  if (!Number.isFinite(weightKg) || weightKg <= 0) return { refused: "bad_weight" };
  if (!rule.dosesPerDay.includes(dosesPerDay))
    return { refused: "doses_per_day_not_allowed" };
  if (rule.minAgeDays !== null && ageDays < rule.minAgeDays)
    return { refused: "below_min_age" };

  const fromWeight = (mgPerKg: number) => {
    const amount = mgPerKg * weightKg;
    return rule.basis === "per_dose"
      ? { perDose: amount, perDay: amount * dosesPerDay }
      : { perDose: amount / dosesPerDay, perDay: amount };
  };
  const low = fromWeight(rule.mgPerKgMin);
  const high = fromWeight(rule.mgPerKgMax);
  const uncapped = {
    perDose: { min: round(low.perDose), max: round(high.perDose) },
    perDay: { min: round(low.perDay), max: round(high.perDay) },
  };

  const cappedBy: DoseCalculation["cappedBy"] = [];
  const cap = (value: { perDose: number; perDay: number }) => {
    let { perDose, perDay } = value;
    if (rule.maxMgPerDay !== null && perDay > rule.maxMgPerDay) {
      perDay = rule.maxMgPerDay;
      perDose = perDay / dosesPerDay;
      if (!cappedBy.includes("maxMgPerDay")) cappedBy.push("maxMgPerDay");
    }
    if (rule.maxMgPerDose !== null && perDose > rule.maxMgPerDose) {
      perDose = rule.maxMgPerDose;
      perDay = perDose * dosesPerDay;
      if (!cappedBy.includes("maxMgPerDose")) cappedBy.push("maxMgPerDose");
    }
    return { perDose, perDay };
  };
  const cappedLow = cap(low);
  const cappedHigh = cap(high);

  return {
    ruleId: rule.id,
    weightKg,
    dosesPerDay,
    basis: rule.basis,
    mgPerKg: { min: rule.mgPerKgMin, max: rule.mgPerKgMax },
    uncapped,
    perDose: { min: round(cappedLow.perDose), max: round(cappedHigh.perDose) },
    perDay: { min: round(cappedLow.perDay), max: round(cappedHigh.perDay) },
    cappedBy,
  };
}

/** Rules whose generic name contains every word of the query. */
export function searchRules(rules: readonly DosingRule[], query: string): DosingRule[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  return rules.filter((rule) => {
    const name = rule.genericName.toLowerCase();
    return words.every((word) => name.includes(word));
  });
}
