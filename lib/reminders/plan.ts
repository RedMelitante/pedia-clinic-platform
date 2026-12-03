/**
 * Decides which reminder messages to send. Pure functions: no database, no
 * network, no clock of their own. Used by the `send-reminders` job
 * (supabase/functions/send-reminders) and unit-tested with fake data.
 *
 * Consent is already enforced by the database functions that produce the
 * candidate rows. As a second check, every row here must carry a valid
 * Philippine mobile number or it is dropped.
 *
 * This file is also loaded by the Supabase Edge Function, so it has no imports.
 */
export type ReminderKind = "appointment" | "vaccine_due" | "vaccine_overdue";

export const REMINDER_KINDS: readonly ReminderKind[] = [
  "appointment",
  "vaccine_due",
  "vaccine_overdue",
];

export const REMINDER_PLACEHOLDERS = [
  "child_name",
  "clinic_name",
  "clinic_phone",
  "date",
  "time",
] as const;
type Placeholder = (typeof REMINDER_PLACEHOLDERS)[number];

/** Two SMS segments. Longer wording is cut so costs stay predictable. */
export const MAX_SMS_LENGTH = 320;

/**
 * Starting wording. It names no vaccine and no diagnosis, because phones
 * are often shared. Clinics can edit it in Settings.
 */
export const DEFAULT_REMINDER_TEMPLATES: Record<ReminderKind, string> = {
  appointment:
    "Reminder from {clinic_name}: {child_name} has an appointment on {date} at {time}. To change it, please call {clinic_phone}.",
  vaccine_due:
    "Reminder from {clinic_name}: {child_name} is due for a vaccine visit soon. Please call {clinic_phone} to book.",
  vaccine_overdue:
    "Reminder from {clinic_name}: {child_name} has a vaccine visit that is past due. Please call {clinic_phone} to book.",
};

export const DEFAULT_DAYS_OFFSET: Record<ReminderKind, number> = {
  appointment: 1,
  vaccine_due: 7,
  vaccine_overdue: 7,
};

const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000; // The Philippines has no daylight saving time.
const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
const PH_MOBILE = /^\+639\d{9}$/;

const inManila = (instant: Date) => new Date(instant.getTime() + MANILA_OFFSET_MS);

/** The Manila calendar date of an instant, as YYYY-MM-DD. */
export function manilaDate(instant: Date): string {
  return inManila(instant).toISOString().slice(0, 10);
}

/** Messages go out only between 8:00 am and 6:59 pm Manila time. */
export function isWithinSendWindow(now: Date): boolean {
  const hour = inManila(now).getUTCHours();
  return hour >= 8 && hour < 19;
}

export function addDaysIso(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** "Dec 4" and "9:30 AM" in Manila time. */
export function manilaDateAndTime(instant: Date): { date: string; time: string } {
  const local = inManila(instant);
  const hour = local.getUTCHours();
  const minute = local.getUTCMinutes().toString().padStart(2, "0");
  return {
    date: `${MONTHS[local.getUTCMonth()]} ${local.getUTCDate()}`,
    time: `${hour % 12 === 0 ? 12 : hour % 12}:${minute} ${hour < 12 ? "AM" : "PM"}`,
  };
}

/** Fill `{placeholders}`; unknown ones are removed. The result is one tidy line. */
export function renderTemplate(
  template: string,
  values: Partial<Record<Placeholder, string>>,
): string {
  const text = template
    .replace(/\{([a-z_]+)\}/g, (_whole, name: string) =>
      (REMINDER_PLACEHOLDERS as readonly string[]).includes(name)
        ? (values[name as Placeholder] ?? "")
        : "",
    )
    .replace(/\s+/g, " ")
    .trim();
  return text.length > MAX_SMS_LENGTH ? text.slice(0, MAX_SMS_LENGTH) : text;
}

export type PlannedMessage = {
  clinicId: string;
  guardianId: string;
  patientId: string;
  kind: ReminderKind;
  to: string;
  body: string;
  /** The same event and guardian always give the same key, so nothing is sent twice. */
  dedupeKey: string;
};

type Recipient = {
  clinic_id: string;
  clinic_name: string;
  clinic_phone: string | null;
  template_text: string;
  patient_id: string;
  patient_first_name: string;
  guardian_id: string;
  guardian_mobile: string | null;
};

export type AppointmentCandidate = Recipient & {
  appointment_id: string;
  starts_at: string;
};

function message(
  row: Recipient,
  kind: ReminderKind,
  dedupeKey: string,
  extra: Partial<Record<Placeholder, string>> = {},
): PlannedMessage | undefined {
  if (!row.guardian_mobile || !PH_MOBILE.test(row.guardian_mobile)) return undefined;
  const body = renderTemplate(row.template_text, {
    child_name: row.patient_first_name,
    clinic_name: row.clinic_name,
    clinic_phone: row.clinic_phone ?? "",
    ...extra,
  });
  if (body === "") return undefined;
  return {
    clinicId: row.clinic_id,
    guardianId: row.guardian_id,
    patientId: row.patient_id,
    kind,
    to: row.guardian_mobile,
    body,
    dedupeKey,
  };
}

/** One message per appointment and guardian. */
export function planAppointmentMessages(
  rows: readonly AppointmentCandidate[],
): PlannedMessage[] {
  const planned = new Map<string, PlannedMessage>();
  for (const row of rows) {
    const startsAt = new Date(row.starts_at);
    if (Number.isNaN(startsAt.getTime())) continue;
    const key = `appointment:${row.appointment_id}:${row.guardian_id}`;
    const item = message(row, "appointment", key, manilaDateAndTime(startsAt));
    if (item && !planned.has(key)) planned.set(key, item);
  }
  return [...planned.values()];
}

type GivenDose = {
  id: string;
  vaccineCode: string | null;
  givenOn: string;
  verified: boolean;
};
type ForecastEntry = { recommendedOn?: string };
/** The part of the immunization forecast (lib/clinical/immunization.ts) used here. */
export type ForecastFn<Schedule> = (
  patient: { dob: string },
  history: readonly GivenDose[],
  schedules: readonly Schedule[],
  today: string,
) => { overdue: ForecastEntry[]; due: ForecastEntry[]; upcoming: ForecastEntry[] };

export type VaccineCandidate = Recipient & {
  kind: "vaccine_due" | "vaccine_overdue";
  days_offset: number;
  patient_dob: string;
  doses: GivenDose[];
};

/**
 * One message per child, guardian and due date.
 * - vaccine_due: a dose is recommended within the next `days_offset` days.
 * - vaccine_overdue: a dose has been overdue for at least `days_offset` days
 *   counted from its recommended date.
 * With no signed-off schedule there is nothing to forecast, so nothing is sent.
 */
export function planVaccineMessages<Schedule>(
  rows: readonly VaccineCandidate[],
  schedules: readonly Schedule[],
  today: string,
  forecast: ForecastFn<Schedule>,
): PlannedMessage[] {
  if (schedules.length === 0) return [];
  const planned = new Map<string, PlannedMessage>();
  for (const row of rows) {
    const result = forecast({ dob: row.patient_dob }, row.doses, schedules, today);
    const dates = (
      row.kind === "vaccine_due"
        ? [...result.due, ...result.upcoming]
            .map((entry) => entry.recommendedOn)
            .filter(
              (date): date is string =>
                date !== undefined &&
                date >= today &&
                date <= addDaysIso(today, row.days_offset),
            )
        : result.overdue
            .map((entry) => entry.recommendedOn)
            .filter(
              (date): date is string =>
                date !== undefined && addDaysIso(date, row.days_offset) <= today,
            )
    ).sort();
    const first = dates[0];
    if (!first) continue;
    const key = `${row.kind}:${row.patient_id}:${row.guardian_id}:${first}`;
    const item = message(row, row.kind, key);
    if (item && !planned.has(key)) planned.set(key, item);
  }
  return [...planned.values()];
}
