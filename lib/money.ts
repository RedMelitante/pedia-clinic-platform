/**
 * Money is stored as whole centavos (CLAUDE.md rule 8). These helpers turn
 * what staff type ("1,250.50") into centavos and back, without floating
 * point arithmetic on amounts.
 */
export const MAX_CENTAVOS = 100_000_000;

/** "1,250.5" → 125050. Returns undefined for anything that is not a peso amount. */
export function parsePesos(text: string): number | undefined {
  const cleaned = text.replace(/[₱,\s]/g, "");
  const match = /^(\d{1,7})(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!match) return undefined;
  const centavos = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return centavos <= MAX_CENTAVOS ? centavos : undefined;
}

/** 125050 → "₱1,250.50" */
export function formatPesos(centavos: number): string {
  const sign = centavos < 0 ? "-" : "";
  const absolute = Math.abs(Math.trunc(centavos));
  const pesos = Math.floor(absolute / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${sign}₱${pesos}.${(absolute % 100).toString().padStart(2, "0")}`;
}

/** 125050 → "1250.50", for putting a price back into a form field. */
export function centavosToInput(centavos: number): string {
  return `${Math.floor(centavos / 100)}.${(centavos % 100).toString().padStart(2, "0")}`;
}
