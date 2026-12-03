import type { Metadata } from "next";
import Link from "next/link";

import { createClinic } from "@/app/actions/clinics";
import { ActionForm } from "@/components/action-form";
import { CheckField, Field } from "@/components/field";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { listMemberships } from "@/lib/auth";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("clinics.title") };

export default async function ClinicsPage() {
  const memberships = await listMemberships();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("clinics.title")} />

      {memberships.length === 0 ? (
        <p className="text-muted-foreground">{t("clinics.empty")}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {memberships.map((membership) => (
            <li key={membership.clinicId}>
              <Card>
                <CardContent className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{membership.clinicName}</p>
                    <p className="text-sm text-muted-foreground">
                      {membership.roles.map((role) => t(`roles.${role}`)).join(", ")}
                    </p>
                  </div>
                  <Button asChild>
                    <Link href={`/c/${membership.clinicId}`}>
                      {t("clinics.open")}
                      <span className="sr-only"> {membership.clinicName}</span>
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>{t("clinics.createTitle")}</h2>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ActionForm action={createClinic} submitLabel="clinics.create">
            <Field name="name" label={t("clinics.name")} required maxLength={120} />
            <Field
              name="displayName"
              label={t("clinics.yourName")}
              hint={t("clinics.yourNameHint")}
              autoComplete="name"
              required
              maxLength={120}
            />
            <CheckField name="isDoctor" label={t("clinics.isDoctor")} />
            <Field name="address" label={t("clinics.address")} maxLength={300} />
            <Field name="phone" label={t("clinics.phone")} type="tel" maxLength={40} />
          </ActionForm>
        </CardContent>
      </Card>
    </div>
  );
}
