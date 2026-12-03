import type { Metadata } from "next";
import Link from "next/link";

import {
  addToQueue,
  callNextPatient,
  setAppointmentStatus,
} from "@/app/actions/appointments";
import { startVisit } from "@/app/actions/visits";
import { ActionForm } from "@/components/action-form";
import { AutoRefresh } from "@/components/auto-refresh";
import { PageHeader } from "@/components/page-header";
import { QueueBoard, type QueueCard } from "@/components/queue-board";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireClinic } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { ageToday, listName } from "@/lib/patients";
import { listDoctors } from "@/lib/queries";
import { can } from "@/lib/roles";
import {
  formatManilaTime,
  formatWeekday,
  manilaDayRangeUtc,
  manilaIsoDate,
} from "@/lib/time";

export const metadata: Metadata = { title: t("home.title") };

const PATIENT_COLUMNS = "id, first_name, middle_name, last_name, dob";

export default async function ClinicHomePage({ params }: PageProps<"/c/[clinicId]">) {
  const { clinicId } = await params;
  const { supabase, user, member } = await requireClinic(clinicId);
  const today = manilaIsoDate(new Date());
  const range = manilaDayRangeUtc(today);

  const [doctors, { data: entries }, { data: expected }] = await Promise.all([
    listDoctors(supabase, clinicId),
    supabase
      .from("queue_entries")
      .select(
        `id, position, status, visit_type, arrived_at, doctor_id, patients(${PATIENT_COLUMNS})`,
      )
      .eq("clinic_id", clinicId)
      .eq("queue_date", today)
      .neq("status", "cancelled")
      .order("position"),
    supabase
      .from("appointments")
      .select(`id, starts_at, visit_type, doctor_id, patients(${PATIENT_COLUMNS})`)
      .eq("clinic_id", clinicId)
      .eq("status", "booked")
      .is("deleted_at", null)
      .gte("starts_at", range.start)
      .lt("starts_at", range.end)
      .order("starts_at"),
  ]);
  const doctorName = new Map(doctors.map((doctor) => [doctor.userId, doctor.name]));

  const cards: QueueCard[] = (entries ?? []).flatMap((entry) =>
    entry.patients
      ? [
          {
            id: entry.id,
            position: entry.position,
            status: entry.status,
            visitType: entry.visit_type,
            arrivedAt: entry.arrived_at,
            doctorName: entry.doctor_id
              ? (doctorName.get(entry.doctor_id) ?? null)
              : null,
            patient: entry.patients,
          },
        ]
      : [],
  );

  const isDoctor = can.seePatients(member.roles);
  const mine = (entries ?? []).filter(
    (entry) => entry.doctor_id === user.id || entry.doctor_id === null,
  );
  const nowSeeing = (entries ?? []).filter(
    (entry) => entry.status === "with_doctor" && entry.doctor_id === user.id,
  );
  const waitingForMe = mine.filter((entry) => entry.status === "waiting");
  const nextUp = waitingForMe[0];

  return (
    <div className="flex flex-col gap-6">
      <AutoRefresh />
      <PageHeader title={t("home.title")}>
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <Link href={`/c/${clinicId}/queue/new`}>{t("queue.addWalkIn")}</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={`/c/${clinicId}/appointments/new`}>{t("appointments.book")}</Link>
          </Button>
        </div>
      </PageHeader>
      <p className="text-muted-foreground">
        {t("home.welcome", { name: member.displayName })} · {formatWeekday(today)}
      </p>

      {isDoctor ? (
        <Card data-testid="next-patient">
          <CardHeader>
            <CardTitle>
              <h2>{t("queue.nextPatient")}</h2>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {nowSeeing.map((entry) =>
              entry.patients ? (
                <div
                  key={entry.id}
                  className="flex flex-wrap items-center gap-x-4 gap-y-2"
                >
                  <p>
                    <span className="text-sm text-muted-foreground">
                      {t("queue.nowSeeing")}
                    </span>
                    <span className="block font-medium">
                      {listName(entry.patients)} · {ageToday(entry.patients.dob)}
                    </span>
                  </p>
                  <Button asChild variant="outline">
                    <Link href={`/c/${clinicId}/patients/${entry.patients.id}`}>
                      {t("queue.openChart")}
                    </Link>
                  </Button>
                  <ActionForm
                    action={startVisit}
                    submitLabel="visits.start"
                    className="flex flex-col gap-1"
                  >
                    <input type="hidden" name="clinicId" value={clinicId} />
                    <input type="hidden" name="patientId" value={entry.patients.id} />
                    <input type="hidden" name="visitType" value={entry.visit_type} />
                    <input type="hidden" name="queueEntryId" value={entry.id} />
                  </ActionForm>
                </div>
              ) : null,
            )}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <p>
                <span className="text-sm text-muted-foreground">
                  {t("queue.waitingCount", { count: waitingForMe.length })}
                </span>
                {nextUp?.patients ? (
                  <span className="block font-medium">
                    {t("queue.number", { position: nextUp.position })} ·{" "}
                    {listName(nextUp.patients)} · {t(`visitTypes.${nextUp.visit_type}`)}
                  </span>
                ) : null}
              </p>
              {nextUp ? (
                <ActionForm
                  action={callNextPatient}
                  submitLabel="queue.callNext"
                  className="flex flex-col gap-1"
                >
                  <input type="hidden" name="clinicId" value={clinicId} />
                </ActionForm>
              ) : null}
            </div>
          </CardContent>
        </Card>
      ) : null}

      <section aria-labelledby="queue-heading" className="flex flex-col gap-3">
        <h2 id="queue-heading" className="text-lg font-semibold">
          {t("queue.title")}
        </h2>
        <QueueBoard clinicId={clinicId} cards={cards} />
      </section>

      <section aria-labelledby="expected-heading" className="flex flex-col gap-3">
        <h2 id="expected-heading" className="text-lg font-semibold">
          {t("appointments.expected")}
        </h2>
        {(expected ?? []).length === 0 ? (
          <p className="text-muted-foreground">{t("appointments.noneExpected")}</p>
        ) : (
          <ul
            data-testid="expected-list"
            className="flex flex-col divide-y rounded-lg border bg-card"
          >
            {(expected ?? []).map((appointment) =>
              appointment.patients ? (
                <li
                  key={appointment.id}
                  className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3"
                >
                  <p className="min-w-0">
                    <span className="font-medium tabular-nums">
                      {formatManilaTime(appointment.starts_at)}
                    </span>{" "}
                    ·{" "}
                    <span className="font-medium">{listName(appointment.patients)}</span>
                    <span className="block text-sm text-muted-foreground">
                      {t(`visitTypes.${appointment.visit_type}`)}
                      {doctorName.get(appointment.doctor_id)
                        ? ` · ${t("appointments.with", { doctor: doctorName.get(appointment.doctor_id)! })}`
                        : ""}
                    </span>
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <ActionForm
                      action={addToQueue}
                      submitLabel="appointments.arrived"
                      className="flex flex-col gap-1"
                    >
                      <input type="hidden" name="clinicId" value={clinicId} />
                      <input
                        type="hidden"
                        name="patientId"
                        value={appointment.patients.id}
                      />
                      <input
                        type="hidden"
                        name="visitType"
                        value={appointment.visit_type}
                      />
                      <input
                        type="hidden"
                        name="doctorId"
                        value={appointment.doctor_id}
                      />
                      <input type="hidden" name="appointmentId" value={appointment.id} />
                      <input type="hidden" name="stay" value="1" />
                    </ActionForm>
                    <ActionForm
                      action={setAppointmentStatus}
                      submitLabel="appointments.noShow"
                      submitVariant="outline"
                      className="flex flex-col gap-1"
                    >
                      <input type="hidden" name="clinicId" value={clinicId} />
                      <input type="hidden" name="appointmentId" value={appointment.id} />
                      <input type="hidden" name="status" value="no_show" />
                    </ActionForm>
                  </div>
                </li>
              ) : null,
            )}
          </ul>
        )}
      </section>
    </div>
  );
}
