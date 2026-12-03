import type { Metadata } from "next";

import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireClinic } from "@/lib/auth";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("home.title") };

export default async function ClinicHomePage({ params }: PageProps<"/c/[clinicId]">) {
  const { clinicId } = await params;
  const { member } = await requireClinic(clinicId);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <PageHeader title={t("home.title")} />
      <Card>
        <CardHeader>
          <CardTitle>{t("home.welcome", { name: member.displayName })}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">{t("home.emptyBody")}</p>
        </CardContent>
      </Card>
    </div>
  );
}
