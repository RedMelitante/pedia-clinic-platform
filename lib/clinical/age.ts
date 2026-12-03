/**
 * Chronological age from calendar dates. Pure functions, no timezone maths:
 * callers pass `YYYY-MM-DD` strings (the date of birth and "today" in Manila).
 *
 * The display thresholds (when to switch from days to weeks to months) are a
 * display convention listed in docs/DECISIONS.md for the advising pediatrician
 * to confirm. Corrected age for preterm babies is NOT implemented here; its
 * rules are still to be confirmed (docs/DECISIONS.md, "Still open").
 */

export type Age = {
  /** Completed years. */
  years: number;
  /** Completed months after the last completed year (0–11). */
  months: number;
  /** Days after the last completed month. */
  days: number;
  /** Completed months since birth. */
  totalMonths: number;
  /** Days since birth. */
  totalDays: number;
};

type Ymd = { y: number; m: number; d: number };

function parse(iso: string): Ymd {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) throw new RangeError("Expected a YYYY-MM-DD date");
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const check = new Date(Date.UTC(y, m - 1, d));
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== m - 1 ||
    check.getUTCDate() !== d
  ) {
    throw new RangeError("Not a real calendar date");
  }
  return { y, m, d };
}

const dayNumber = ({ y, m, d }: Ymd) => Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** Age on `onDate` for a child born on `dob`. Throws if `onDate` is before `dob`. */
export function calculateAge(dob: string, onDate: string): Age {
  const birth = parse(dob);
  const on = parse(onDate);
  const totalDays = dayNumber(on) - dayNumber(birth);
  if (totalDays < 0) throw new RangeError("The date is before the date of birth");

  let totalMonths = (on.y - birth.y) * 12 + (on.m - birth.m);
  // A month is complete once the birth day-of-month is reached. For a child
  // born on the 31st, a shorter month completes on its last day.
  const anniversaryDay = Math.min(birth.d, daysInMonth(on.y, on.m));
  if (on.d < anniversaryDay) totalMonths -= 1;

  // Days since the last completed month.
  const anchorMonthIndex = birth.y * 12 + (birth.m - 1) + totalMonths;
  const anchorY = Math.floor(anchorMonthIndex / 12);
  const anchorM = (anchorMonthIndex % 12) + 1;
  const anchor: Ymd = {
    y: anchorY,
    m: anchorM,
    d: Math.min(birth.d, daysInMonth(anchorY, anchorM)),
  };

  return {
    years: Math.floor(totalMonths / 12),
    months: totalMonths % 12,
    days: dayNumber(on) - dayNumber(anchor),
    totalMonths,
    totalDays,
  };
}

export type AgeUnits = { day: string; week: string; month: string; year: string };

const DEFAULT_UNITS: AgeUnits = { day: "d", week: "wk", month: "mo", year: "y" };

/**
 * Pediatric display format (PRD 3.2): "5 d", "3 wk", "7 mo", "2 y 4 mo".
 * - under 14 days: days
 * - under 3 months: completed weeks
 * - under 2 years: completed months
 * - 2 years and over: years and months (months omitted when zero)
 */
export function formatPediatricAge(
  dob: string,
  onDate: string,
  units: AgeUnits = DEFAULT_UNITS,
): string {
  const age = calculateAge(dob, onDate);
  if (age.totalDays < 14) return `${age.totalDays} ${units.day}`;
  if (age.totalMonths < 3) return `${Math.floor(age.totalDays / 7)} ${units.week}`;
  if (age.totalMonths < 24) return `${age.totalMonths} ${units.month}`;
  return age.months === 0
    ? `${age.years} ${units.year}`
    : `${age.years} ${units.year} ${age.months} ${units.month}`;
}
