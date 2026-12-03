/**
 * Time rules (CLAUDE.md rule 7):
 * - timestamps are stored in UTC and displayed in Asia/Manila
 * - dates of birth are plain calendar dates (`YYYY-MM-DD`), never shifted by a timezone
 */
export const CLINIC_TIME_ZONE = "Asia/Manila";
const LOCALE = "en-PH";

const dateTimeFormat = new Intl.DateTimeFormat(LOCALE, {
  timeZone: CLINIC_TIME_ZONE,
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

const dateFormat = new Intl.DateTimeFormat(LOCALE, {
  timeZone: CLINIC_TIME_ZONE,
  year: "numeric",
  month: "short",
  day: "numeric",
});

const isoDateFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: CLINIC_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const plainDateFormat = new Intl.DateTimeFormat(LOCALE, {
  timeZone: "UTC",
  year: "numeric",
  month: "short",
  day: "numeric",
});

function toDate(value: Date | string): Date {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) {
    throw new RangeError("Invalid timestamp");
  }
  return date;
}

/** A UTC timestamp shown as Manila date and time, e.g. "Dec 3, 2026, 7:30 PM". */
export function formatManilaDateTime(value: Date | string): string {
  return dateTimeFormat.format(toDate(value));
}

/** A UTC timestamp shown as the Manila calendar date, e.g. "Dec 3, 2026". */
export function formatManilaDate(value: Date | string): string {
  return dateFormat.format(toDate(value));
}

/** The Manila calendar date of a UTC timestamp as `YYYY-MM-DD`. */
export function manilaIsoDate(value: Date | string): string {
  return isoDateFormat.format(toDate(value));
}

/**
 * Format a calendar date stored as `YYYY-MM-DD` (e.g. a date of birth)
 * without applying any timezone shift.
 */
export function formatPlainDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) throw new RangeError("Expected a YYYY-MM-DD date");
  const [, y, m, d] = match;
  const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  if (
    date.getUTCFullYear() !== Number(y) ||
    date.getUTCMonth() !== Number(m) - 1 ||
    date.getUTCDate() !== Number(d)
  ) {
    throw new RangeError("Not a real calendar date");
  }
  return plainDateFormat.format(date);
}

const timeFormat = new Intl.DateTimeFormat(LOCALE, {
  timeZone: CLINIC_TIME_ZONE,
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

const weekdayFormat = new Intl.DateTimeFormat(LOCALE, {
  timeZone: "UTC",
  weekday: "short",
  month: "short",
  day: "numeric",
});

/** Manila has no daylight saving time: it is always UTC+8. */
const MANILA_OFFSET = "+08:00";

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** A UTC timestamp shown as Manila clock time, e.g. "9:30 AM". */
export function formatManilaTime(value: Date | string): string {
  return timeFormat.format(toDate(value));
}

/** A Manila calendar date and clock time (`YYYY-MM-DD`, `HH:MM`) as a UTC instant. */
export function manilaDateTimeToUtc(isoDate: string, time: string): Date {
  if (!isIsoDate(isoDate) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    throw new RangeError("Expected YYYY-MM-DD and HH:MM");
  }
  return new Date(`${isoDate}T${time}:00${MANILA_OFFSET}`);
}

/** Add days to a `YYYY-MM-DD` calendar date. */
export function addDays(isoDate: string, days: number): string {
  if (!isIsoDate(isoDate)) throw new RangeError("Expected a YYYY-MM-DD date");
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** UTC start (inclusive) and end (exclusive) of one or more Manila calendar days. */
export function manilaDayRangeUtc(
  isoDate: string,
  days = 1,
): { start: string; end: string } {
  return {
    start: manilaDateTimeToUtc(isoDate, "00:00").toISOString(),
    end: manilaDateTimeToUtc(addDays(isoDate, days), "00:00").toISOString(),
  };
}

/** The Monday of the week that holds a `YYYY-MM-DD` date. */
export function startOfWeek(isoDate: string): string {
  if (!isIsoDate(isoDate)) throw new RangeError("Expected a YYYY-MM-DD date");
  const weekday = new Date(`${isoDate}T00:00:00Z`).getUTCDay();
  return addDays(isoDate, -((weekday + 6) % 7));
}

/** A `YYYY-MM-DD` calendar date with its weekday, e.g. "Thu, Dec 3". */
export function formatWeekday(isoDate: string): string {
  if (!isIsoDate(isoDate)) throw new RangeError("Expected a YYYY-MM-DD date");
  return weekdayFormat.format(new Date(`${isoDate}T00:00:00Z`));
}

/** Whole minutes from a UTC timestamp until now (never negative). */
export function minutesSince(value: Date | string, now: Date = new Date()): number {
  return Math.max(0, Math.floor((now.getTime() - toDate(value).getTime()) / 60_000));
}
