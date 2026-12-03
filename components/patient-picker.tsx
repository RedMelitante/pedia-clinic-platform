import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { t } from "@/lib/i18n";
import { ageToday, listName } from "@/lib/patients";

export type PickerPatient = {
  id: string;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  dob: string;
  guardian_name: string | null;
};

/** Search box and result list for choosing a child; each result links to `hrefFor(id)`. */
export function PatientPicker({
  query,
  patients,
  hrefFor,
}: {
  query: string;
  patients: PickerPatient[];
  hrefFor: (patientId: string) => string;
}) {
  return (
    <div className="flex flex-col gap-4">
      <form method="get" role="search" className="flex flex-col gap-1.5">
        <Label htmlFor="q">{t("patients.searchLabel")}</Label>
        <div className="flex gap-2">
          <Input id="q" name="q" type="search" defaultValue={query} autoComplete="off" />
          <Button type="submit" variant="outline">
            {t("patients.search")}
          </Button>
        </div>
      </form>
      {patients.length === 0 ? (
        <p className="text-muted-foreground">
          {query ? t("patients.noResults") : t("patients.empty")}
        </p>
      ) : (
        <ul className="flex flex-col divide-y rounded-lg border bg-card">
          {patients.map((patient) => (
            <li key={patient.id}>
              <Link
                href={hrefFor(patient.id)}
                className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 hover:bg-accent/60"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{listName(patient)}</span>
                  <span className="block text-sm text-muted-foreground">
                    {ageToday(patient.dob)}
                  </span>
                </span>
                {patient.guardian_name ? (
                  <span className="text-sm text-muted-foreground">
                    {patient.guardian_name}
                  </span>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
