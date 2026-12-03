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
