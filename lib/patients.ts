import { formatPediatricAge } from "@/lib/clinical/age";
import { t } from "@/lib/i18n";
import { manilaIsoDate } from "@/lib/time";

type NameParts = { first_name: string; middle_name?: string | null; last_name: string };

/** "Family, Given Middle" — the order used on clinic lists. */
export function listName({ first_name, middle_name, last_name }: NameParts): string {
  return `${last_name}, ${first_name}${middle_name ? ` ${middle_name}` : ""}`;
}

export function fullName({ first_name, middle_name, last_name }: NameParts): string {
  return [first_name, middle_name, last_name].filter(Boolean).join(" ");
}

/** A child's age today (Manila date) in pediatric format, with translated units. */
export function ageToday(dob: string, now: Date = new Date()): string {
  return formatPediatricAge(dob, manilaIsoDate(now), {
    day: t("age.day"),
    week: t("age.week"),
    month: t("age.month"),
    year: t("age.year"),
  });
}
