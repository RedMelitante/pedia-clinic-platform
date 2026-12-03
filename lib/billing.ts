/** Totals for bills and sales summaries. Amounts are whole centavos. */
export const PAYMENT_METHODS = ["cash", "gcash", "maya", "card", "hmo"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export const PRICE_CATEGORIES = ["consult", "vaccine", "procedure", "other"] as const;

// The line total is computed by the database, so its generated type is nullable.
type ChargeRow = { amount_centavos: number | null; deleted_at: string | null };
type PaymentRow = {
  amount_centavos: number;
  method: PaymentMethod;
  deleted_at: string | null;
};

export type BillingSummary = {
  charged: number;
  paid: number;
  /** Positive when the family still owes; negative when they paid more than charged. */
  balance: number;
  byMethod: Record<PaymentMethod, number>;
  voided: number;
};

/** Voided entries are left out of every total. */
export function summarize(
  charges: readonly ChargeRow[],
  payments: readonly PaymentRow[],
): BillingSummary {
  const byMethod: Record<PaymentMethod, number> = {
    cash: 0,
    gcash: 0,
    maya: 0,
    card: 0,
    hmo: 0,
  };
  let charged = 0;
  let paid = 0;
  let voided = 0;
  for (const charge of charges) {
    if (charge.deleted_at) voided += 1;
    else charged += charge.amount_centavos ?? 0;
  }
  for (const payment of payments) {
    if (payment.deleted_at) voided += 1;
    else {
      paid += payment.amount_centavos;
      byMethod[payment.method] += payment.amount_centavos;
    }
  }
  return { charged, paid, balance: charged - paid, byMethod, voided };
}
