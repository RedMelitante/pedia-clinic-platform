import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requireClinic } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { ageToday, listName } from "@/lib/patients";
import { formatPhMobile } from "@/lib/phone";

export const metadata: Metadata = { title: t("patients.title") };

export default async function PatientsPage({
  params,
  searchParams,
}: PageProps<"/c/[clinicId]/patients">) {
  const { clinicId } = await params;
  const rawQuery = (await searchParams).q;
  const query = (typeof rawQuery === "string" ? rawQuery : "").slice(0, 100);
  const { supabase, member } = await requireClinic(clinicId);
  const canRegister =
    member.roles.includes("doctor") || member.roles.includes("secretary");

  const { data: patients } = await supabase.rpc("search_patients", {
    p_clinic_id: clinicId,
    p_query: query,
    p_limit: 50,
  });
  const rows = patients ?? [];

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <PageHeader title={t("patients.title")}>
        {canRegister ? (
          <Button asChild>
            <Link href={`/c/${clinicId}/patients/new`}>{t("patients.register")}</Link>
          </Button>
        ) : null}
      </PageHeader>

      <form method="get" role="search" className="flex flex-col gap-1.5">
        <Label htmlFor="q">{t("patients.searchLabel")}</Label>
        <div className="flex gap-2">
          <Input id="q" name="q" type="search" defaultValue={query} autoComplete="off" />
          <Button type="submit" variant="outline">
            {t("patients.search")}
          </Button>
        </div>
      </form>

      {rows.length === 0 ? (
        <p className="text-muted-foreground">
          {query ? t("patients.noResults") : t("patients.empty")}
        </p>
      ) : (
        <>
          <ul className="flex flex-col divide-y rounded-lg border bg-card">
            {rows.map((patient) => (
              <li key={patient.id}>
                <Link
                  href={`/c/${clinicId}/patients/${patient.id}`}
                  className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 hover:bg-accent/60"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">
                      {listName(patient)}
                    </span>
                    <span className="block text-sm text-muted-foreground">
                      {ageToday(patient.dob)} · {t(`sex.${patient.sex}`)}
                    </span>
                  </span>
                  {patient.guardian_name ? (
                    <span className="text-sm text-muted-foreground">
                      {patient.guardian_name}
                      {patient.guardian_mobile
                        ? ` · ${formatPhMobile(patient.guardian_mobile)}`
                        : ""}
                    </span>
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
          <p className="text-sm text-muted-foreground">
            {t("patients.resultCount", { count: rows.length })}
          </p>
        </>
      )}
    </div>
  );
}
