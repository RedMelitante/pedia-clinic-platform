/**
 * Immunization forecaster (docs/ARCHITECTURE.md §5, PRD 3.6).
 * A pure function: all ages and intervals come from schedule files in
 * `reference-data/immunization/` that a pediatrician has signed off.
 * Nothing here knows about any particular vaccine.
 */
export type ScheduleDose = {
  label: string;
  /** Youngest age at which this dose counts. */
  minAgeDays: number;
  /** Age at which the dose is recommended. */
  recommendedAgeDays: number;
  /** Age after which the dose is no longer given, or null for no limit. */
  maxAgeDays: number | null;
  /** Shortest gap after the previous dose of this vaccine, or null for dose 1. */
  minIntervalFromPreviousDays: number | null;
};

export type ScheduleVaccine = {
  code: string;
  name: string;
  doses: ScheduleDose[];
  notes?: string;
};

export type Schedule = {
  id: string;
  version: string;
  source: string;
  /** Days after the recommended date before a dose is called overdue. */
  overdueGraceDays: number;
  vaccines: ScheduleVaccine[];
};

export type GivenDose = {
  id: string;
  vaccineCode: string | null;
  /** `YYYY-MM-DD` */
  givenOn: string;
  verified: boolean;
};

export type ForecastStatus = "complete" | "overdue" | "due" | "upcoming" | "past_max_age";

export type ForecastItem = {
  scheduleId: string;
  scheduleVersion: string;
  vaccineCode: string;
  vaccineName: string;
  doseLabel: string;
  doseNumber: number;
  status: ForecastStatus;
  /** Earliest date the dose would count. Absent for complete doses. */
  earliestOn?: string;
  /** Date the dose is recommended (never before `earliestOn`). */
  recommendedOn?: string;
  /** True when the dates assume an earlier dose that has not been given yet. */
  dependsOnEarlierDose?: boolean;
  /** For complete doses: the record that satisfied it. */
  givenDoseId?: string;
  givenOn?: string;
};

/** A recorded dose that does not count, and why. The doctor decides what to do. */
export type InvalidDose = {
  scheduleId: string;
  vaccineCode: string;
  givenDoseId: string;
  givenOn: string;
  reason: "before_min_age" | "too_soon_after_previous" | "extra_dose" | "before_birth";
};

export type Forecast = {
  complete: ForecastItem[];
  overdue: ForecastItem[];
  due: ForecastItem[];
  upcoming: ForecastItem[];
  pastMaxAge: ForecastItem[];
  invalid: InvalidDose[];
  /** True when any counted dose has not been verified by a doctor (D1). */
  reliesOnUnverified: boolean;
};

const DAY = 86_400_000;
const toTime = (isoDate: string) => Date.parse(`${isoDate}T00:00:00Z`);
const toIso = (time: number) => new Date(time).toISOString().slice(0, 10);
const addDays = (isoDate: string, days: number) => toIso(toTime(isoDate) + days * DAY);
const daysBetween = (from: string, to: string) =>
  Math.round((toTime(to) - toTime(from)) / DAY);
const later = (a: string, b: string) => (a >= b ? a : b);

function forecastVaccine(
  schedule: Schedule,
  vaccine: ScheduleVaccine,
  dob: string,
  history: readonly GivenDose[],
  today: string,
  result: Forecast,
): void {
  const given = history
    .filter((dose) => dose.vaccineCode === vaccine.code)
    .sort((a, b) => a.givenOn.localeCompare(b.givenOn) || a.id.localeCompare(b.id));

  const base = {
    scheduleId: schedule.id,
    scheduleVersion: schedule.version,
    vaccineCode: vaccine.code,
    vaccineName: vaccine.name,
  };
  const invalid = (dose: GivenDose, reason: InvalidDose["reason"]) =>
    result.invalid.push({
      scheduleId: schedule.id,
      vaccineCode: vaccine.code,
      givenDoseId: dose.id,
      givenOn: dose.givenOn,
      reason,
    });

  // Match recorded doses to schedule doses in date order. A dose that is too
  // early does not count and the same schedule dose waits for the next record.
  let index = 0;
  let previousValidOn: string | undefined;
  const satisfied: (GivenDose | undefined)[] = [];
  for (const dose of given) {
    const slot = vaccine.doses[index];
    if (!slot) {
      invalid(dose, "extra_dose");
      continue;
    }
    const age = daysBetween(dob, dose.givenOn);
    if (age < 0) {
      invalid(dose, "before_birth");
      continue;
    }
    if (age < slot.minAgeDays) {
      invalid(dose, "before_min_age");
      continue;
    }
    if (
      previousValidOn !== undefined &&
      slot.minIntervalFromPreviousDays !== null &&
      daysBetween(previousValidOn, dose.givenOn) < slot.minIntervalFromPreviousDays
    ) {
      invalid(dose, "too_soon_after_previous");
      continue;
    }
    satisfied[index] = dose;
    previousValidOn = dose.givenOn;
    if (!dose.verified) result.reliesOnUnverified = true;
    result.complete.push({
      ...base,
      doseLabel: slot.label,
      doseNumber: index + 1,
      status: "complete",
      givenDoseId: dose.id,
      givenOn: dose.givenOn,
    });
    index++;
  }

  // Forecast the remaining doses. The first one is anchored on real history;
  // later ones assume each earlier dose is given on its own projected date.
  let anchor = previousValidOn;
  let dependsOnEarlierDose = false;
  for (let i = index; i < vaccine.doses.length; i++) {
    const slot = vaccine.doses[i]!;
    let earliestOn = addDays(dob, slot.minAgeDays);
    if (anchor !== undefined && slot.minIntervalFromPreviousDays !== null) {
      earliestOn = later(earliestOn, addDays(anchor, slot.minIntervalFromPreviousDays));
    }
    const recommendedOn = later(addDays(dob, slot.recommendedAgeDays), earliestOn);
    const item: ForecastItem = {
      ...base,
      doseLabel: slot.label,
      doseNumber: i + 1,
      status: "upcoming",
      earliestOn,
      recommendedOn,
      ...(dependsOnEarlierDose ? { dependsOnEarlierDose: true } : {}),
    };

    const tooOldOn = slot.maxAgeDays === null ? undefined : addDays(dob, slot.maxAgeDays);
    if (tooOldOn !== undefined && (today > tooOldOn || earliestOn > tooOldOn)) {
      item.status = "past_max_age";
      result.pastMaxAge.push(item);
      // Later doses of the series cannot be projected from a dose that will not be given.
      for (let j = i + 1; j < vaccine.doses.length; j++) {
        result.pastMaxAge.push({
          ...base,
          doseLabel: vaccine.doses[j]!.label,
          doseNumber: j + 1,
          status: "past_max_age",
          dependsOnEarlierDose: true,
        });
      }
      return;
    }

    if (dependsOnEarlierDose) {
      result.upcoming.push(item);
    } else if (today > addDays(recommendedOn, schedule.overdueGraceDays)) {
      item.status = "overdue";
      result.overdue.push(item);
    } else if (today >= recommendedOn) {
      item.status = "due";
      result.due.push(item);
    } else {
      result.upcoming.push(item);
    }

    // Assume this dose is given on its recommended date, or today if that has passed.
    anchor = later(recommendedOn, today);
    dependsOnEarlierDose = true;
  }
}

/**
 * What a child has had and what comes next, for each schedule given.
 * `today` and all dates are `YYYY-MM-DD` calendar dates (Manila).
 */
export function forecast(
  patient: { dob: string },
  history: readonly GivenDose[],
  schedules: readonly Schedule[],
  today: string,
): Forecast {
  const result: Forecast = {
    complete: [],
    overdue: [],
    due: [],
    upcoming: [],
    pastMaxAge: [],
    invalid: [],
    reliesOnUnverified: false,
  };
  for (const schedule of schedules) {
    for (const vaccine of schedule.vaccines) {
      forecastVaccine(schedule, vaccine, patient.dob, history, today, result);
    }
  }
  const byDate = (a: ForecastItem, b: ForecastItem) =>
    (a.recommendedOn ?? "").localeCompare(b.recommendedOn ?? "") ||
    a.vaccineName.localeCompare(b.vaccineName);
  result.overdue.sort(byDate);
  result.due.sort(byDate);
  result.upcoming.sort(byDate);
  return result;
}
