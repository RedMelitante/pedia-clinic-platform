import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { requireClinic } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { listMemberNames } from "@/lib/queries";
import { can } from "@/lib/roles";
import { formatManilaDateTime } from "@/lib/time";

export const metadata: Metadata = { title: t("audit.title") };

const ACTIONS = ["create", "update", "delete", "view", "print", "export"] as const;
type Action = (typeof ACTIONS)[number];
const LIMIT = 200;

export default async function AuditLogPage({
  params,
  searchParams,
}: PageProps<"/c/[clinicId]/settings/audit">) {
  const { clinicId } = await params;
  const { supabase, member } = await requireClinic(clinicId);
  if (!can.manageClinic(member.roles)) {
    return (
      <div className="mx-auto flex max-w-3xl flex-col gap-6">
        <PageHeader title={t("audit.title")} />
        <p className="text-muted-foreground">{t("audit.ownersOnly")}</p>
      </div>
    );
  }
  const raw = (await searchParams).action;
  const filter = ACTIONS.find((action) => action === raw);

  let query = supabase
    .from("audit_log")
    .select("id, actor_id, action, entity, at")
    .eq("clinic_id", clinicId)
    .order("at", { ascending: false })
    .limit(LIMIT);
  if (filter) query = query.eq("action", filter);
  const [{ data: rows }, names] = await Promise.all([
    query,
    listMemberNames(supabase, clinicId),
  ]);
  const base = `/c/${clinicId}/settings/audit`;
  const isAction = (value: string): value is Action =>
    (ACTIONS as readonly string[]).includes(value);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <PageHeader title={t("audit.title")} />
      <p className="text-muted-foreground">{t("audit.intro", { count: LIMIT })}</p>
      <nav aria-label={t("audit.filter")} className="flex flex-wrap gap-2">
        <Button asChild variant={filter ? "outline" : "default"}>
          <Link href={base}>{t("audit.all")}</Link>
        </Button>
        {ACTIONS.map((action) => (
          <Button
            key={action}
            asChild
            variant={filter === action ? "default" : "outline"}
          >
            <Link href={`${base}?action=${action}`}>{t(`audit.actions.${action}`)}</Link>
          </Button>
        ))}
      </nav>
      {(rows ?? []).length === 0 ? (
        <p className="text-muted-foreground">{t("audit.none")}</p>
      ) : (
        <ul className="flex flex-col divide-y rounded-lg border" data-testid="audit-list">
          {(rows ?? []).map((row) => (
            <li key={row.id} className="flex flex-wrap justify-between gap-x-4 px-4 py-2">
              <span>
                <span className="font-medium">
                  {names.get(row.actor_id) ?? t("audit.unknownUser")}
                </span>{" "}
                <span className="text-muted-foreground">
                  {t("audit.line", {
                    action: isAction(row.action)
                      ? t(`audit.actions.${row.action}`)
                      : row.action,
                    entity: row.entity.replaceAll("_", " "),
                  })}
                </span>
              </span>
              <span className="text-sm text-muted-foreground">
                {formatManilaDateTime(row.at)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
