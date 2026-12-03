import Link from "next/link";
import type { ReactNode } from "react";

import { setQueueStatus } from "@/app/actions/appointments";
import { ActionForm } from "@/components/action-form";
import { t, type StringKey } from "@/lib/i18n";
import { ageToday, listName } from "@/lib/patients";
import { formatManilaTime, minutesSince } from "@/lib/time";
import type { QueueStatus, VisitType } from "@/lib/validation/appointment";

export type QueueCard = {
  id: string;
  position: number;
  status: QueueStatus;
  visitType: VisitType;
  arrivedAt: string;
  doctorName: string | null;
  patient: {
    id: string;
    first_name: string;
    middle_name: string | null;
    last_name: string;
    dob: string;
  };
};

type Move = { to: QueueStatus; label: StringKey; variant: "default" | "outline" };

const MOVES: Record<QueueStatus, Move[]> = {
  waiting: [
    { to: "with_doctor", label: "queue.start", variant: "default" },
    { to: "cancelled", label: "queue.remove", variant: "outline" },
  ],
  with_doctor: [
    { to: "billing", label: "queue.toBilling", variant: "default" },
    { to: "waiting", label: "queue.backToWaiting", variant: "outline" },
  ],
  billing: [{ to: "finished", label: "queue.finish", variant: "default" }],
  finished: [],
  cancelled: [],
};

const COLUMNS: QueueStatus[] = ["waiting", "with_doctor", "billing", "finished"];

function Column({
  status,
  count,
  children,
}: {
  status: QueueStatus;
  count: number;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={`queue-${status}`}
      data-testid={`queue-${status}`}
      className="flex min-w-0 flex-col gap-3 rounded-lg border bg-muted/40 p-3"
    >
      <h3
        id={`queue-${status}`}
        className="flex items-center justify-between font-semibold"
      >
        {t(`queue.status.${status}`)}
        <span className="rounded-full bg-background px-2.5 py-0.5 text-sm tabular-nums">
          {count}
        </span>
      </h3>
      {count === 0 ? (
        <p className="text-sm text-muted-foreground">{t("queue.empty")}</p>
      ) : (
        <ul className="flex flex-col gap-3">{children}</ul>
      )}
    </section>
  );
}

/** Today's queue as four columns. Presentation only: data comes from the page. */
export function QueueBoard({
  clinicId,
  cards,
}: {
  clinicId: string;
  cards: QueueCard[];
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {COLUMNS.map((status) => {
        const column = cards.filter((card) => card.status === status);
        return (
          <Column key={status} status={status} count={column.length}>
            {column.map((card) => (
              <li
                key={card.id}
                className="flex flex-col gap-2 rounded-md border bg-card p-3"
              >
                <p className="text-sm font-semibold text-muted-foreground tabular-nums">
                  {t("queue.number", { position: card.position })}
                </p>
                <Link
                  href={`/c/${clinicId}/patients/${card.patient.id}`}
                  className="flex min-h-11 flex-col justify-center font-medium text-primary underline-offset-4 hover:underline"
                >
                  {listName(card.patient)}
                </Link>
                <p className="text-sm text-muted-foreground">
                  {ageToday(card.patient.dob)} · {t(`visitTypes.${card.visitType}`)}
                  {card.doctorName ? ` · ${card.doctorName}` : ""}
                </p>
                <p className="text-sm text-muted-foreground">
                  {status === "waiting"
                    ? t("queue.waitingFor", { minutes: minutesSince(card.arrivedAt) })
                    : t("queue.arrivedAt", { time: formatManilaTime(card.arrivedAt) })}
                </p>
                {MOVES[status].length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {MOVES[status].map((move) => (
                      <ActionForm
                        key={move.to}
                        action={setQueueStatus}
                        submitLabel={move.label}
                        submitVariant={move.variant}
                        className="flex flex-col gap-1"
                      >
                        <input type="hidden" name="clinicId" value={clinicId} />
                        <input type="hidden" name="entryId" value={card.id} />
                        <input type="hidden" name="status" value={move.to} />
                      </ActionForm>
                    ))}
                  </div>
                ) : null}
              </li>
            ))}
          </Column>
        );
      })}
    </div>
  );
}
