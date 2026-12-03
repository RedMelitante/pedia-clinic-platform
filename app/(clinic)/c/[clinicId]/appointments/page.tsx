import type { Metadata } from "next";
import Link from "next/link";

import { setAppointmentStatus } from "@/app/actions/appointments";
import { ActionForm } from "@/components/action-form";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requireClinic } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { listName } from "@/lib/patients";
import { listDoctors } from "@/lib/queries";
import {
  addDays,
  formatManilaTime,
  formatWeekday,
  isIsoDate,
  manilaDayRangeUtc,
  manilaIsoDate,
  startOfWeek,
} from "@/lib/time";

export const metadata: Metadata = { title: t("appointments.title") };

export default async function AppointmentsPage({
  params,
  searchParams,
}: PageProps<"/c/[clinicId]/appointments">) {
  const { clinicId } = await params;
  const query = await searchParams;
  const { supabase } = await requireClinic(clinicId);

  const today = manilaIsoDate(new Date());
  const date =
    typeof query.date === "string" && isIsoDate(query.date) ? query.date : today;
  const view = query.view === "week" ? "week" : "day";
  const first = view === "week" ? startOfWeek(date) : date;
  const dayCount = view === "week" ? 7 : 1;
  const days = Array.from({ length: dayCount }, (_, index) => addDays(first, index));
  const range = manilaDayRangeUtc(first, dayCount);

  const [doctors, { data: appointments }] = await Promise.all([
    listDoctors(supabase, clinicId),
    supabase
      .from("appointments")
      .select(
        "id, starts_at, ends_at, visit_type, status, doctor_id, notes, patients(id, first_name, middle_name, last_name)",
      )
      .eq("clinic_id", clinicId)
      .is("deleted_at", null)
      .gte("starts_at", range.start)
      .lt("starts_at", range.end)
      .order("starts_at"),
  ]);
  const doctorName = new Map(doctors.map((doctor) => [doctor.userId, doctor.name]));
  const rows = appointments ?? [];
  const base = `/c/${clinicId}/appointments`;
  const link = (target: string, targetView = view) =>
    `${base}?date=${target}&view=${targetView}`;

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <PageHeader title={t("appointments.title")}>
        <Button asChild>
          <Link href={`${base}/new?date=${date}`}>{t("appointments.book")}</Link>
        </Button>
      </PageHeader>

      <div className="flex flex-wrap items-end gap-2">
        <Button asChild variant="outline">
          <Link href={link(addDays(date, -dayCount))}>{t("appointments.previous")}</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href={link(today)}>{t("appointments.today")}</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href={link(addDays(date, dayCount))}>{t("appointments.next")}</Link>
        </Button>
        <Button asChild variant={view === "day" ? "secondary" : "outline"}>
          <Link
            href={link(date, "day")}
            aria-current={view === "day" ? "page" : undefined}
          >
            {t("appointments.day")}
          </Link>
        </Button>
        <Button asChild variant={view === "week" ? "secondary" : "outline"}>
          <Link
            href={link(date, "week")}
            aria-current={view === "week" ? "page" : undefined}
          >
            {t("appointments.week")}
          </Link>
        </Button>
        <form method="get" className="flex items-end gap-2">
          <input type="hidden" name="view" value={view} />
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="date">{t("appointments.date")}</Label>
            <Input id="date" name="date" type="date" defaultValue={date} />
          </div>
          <Button type="submit" variant="outline">
            {t("appointments.showDate")}
          </Button>
        </form>
      </div>

      {days.map((day) => {
        const dayRows = rows.filter((row) => manilaIsoDate(row.starts_at) === day);
        return (
          <section
            key={day}
            aria-labelledby={`day-${day}`}
            className="flex flex-col gap-2"
          >
            <h2 id={`day-${day}`} className="text-lg font-semibold">
              {formatWeekday(day)}
              {day === today ? ` · ${t("appointments.today")}` : ""}
            </h2>
            {dayRows.length === 0 ? (
              <p className="text-muted-foreground">{t("appointments.emptyDay")}</p>
            ) : (
              <ul className="flex flex-col divide-y rounded-lg border bg-card">
                {dayRows.map((row) =>
                  row.patients ? (
                    <li
                      key={row.id}
                      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3"
                    >
                      <div className="min-w-0">
                        <p>
                          <span className="font-medium tabular-nums">
                            {formatManilaTime(row.starts_at)}
                          </span>{" "}
                          ·{" "}
                          <Link
                            href={`/c/${clinicId}/patients/${row.patients.id}`}
                            className="inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline"
                          >
                            {listName(row.patients)}
                          </Link>
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {t(`visitTypes.${row.visit_type}`)}
                          {doctorName.get(row.doctor_id)
                            ? ` · ${t("appointments.with", { doctor: doctorName.get(row.doctor_id)! })}`
                            : ""}{" "}
                          · {t(`appointments.status.${row.status}`)}
                        </p>
                        {row.notes ? <p className="text-sm">{row.notes}</p> : null}
                      </div>
                      {row.status === "booked" ? (
                        <div className="flex flex-wrap gap-2">
                          <ActionForm
                            action={setAppointmentStatus}
                            submitLabel="appointments.cancel"
                            submitVariant="outline"
                            className="flex flex-col gap-1"
                          >
                            <input type="hidden" name="clinicId" value={clinicId} />
                            <input type="hidden" name="appointmentId" value={row.id} />
                            <input type="hidden" name="status" value="cancelled" />
                          </ActionForm>
                        </div>
                      ) : null}
                    </li>
                  ) : null,
                )}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
