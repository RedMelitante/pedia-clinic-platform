import type { Metadata } from "next";
import Link from "next/link";

import { signIn } from "@/app/actions/auth";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { t } from "@/lib/i18n";
import { safeNextPath } from "@/lib/validation/common";

export const metadata: Metadata = { title: t("auth.signInTitle") };

export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  const next = safeNextPath((await searchParams).next);

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h1>{t("auth.signInTitle")}</h1>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <ActionForm action={signIn} submitLabel="auth.signIn">
          <input type="hidden" name="next" value={next} />
          <Field
            name="email"
            label={t("auth.email")}
            type="email"
            autoComplete="email"
            required
          />
          <Field
            name="password"
            label={t("auth.password")}
            type="password"
            autoComplete="current-password"
            required
          />
        </ActionForm>
        <p className="text-sm text-muted-foreground">
          {t("auth.noAccount")}{" "}
          <Link
            href={`/sign-up?next=${encodeURIComponent(next)}`}
            className="inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline"
          >
            {t("auth.goToSignUp")}
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
