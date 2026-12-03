import type { Metadata } from "next";
import Link from "next/link";

import { TotpCodeForm, TotpSetup } from "@/components/mfa-forms";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { hasSecondFactor, requireUser } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { safeNextPath } from "@/lib/validation/common";

export const metadata: Metadata = { title: t("mfa.title") };

export default async function MfaPage({ searchParams }: PageProps<"/account/mfa">) {
  const next = safeNextPath((await searchParams).next);
  const { supabase } = await requireUser();

  if (await hasSecondFactor(supabase)) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={t("mfa.title")} />
        <p>{t("mfa.active")}</p>
        <div>
          <Button asChild>
            <Link href={next}>{t("mfa.continue")}</Link>
          </Button>
        </div>
      </div>
    );
  }

  const { data: factors } = await supabase.auth.mfa.listFactors();
  const verified = factors?.totp.find((factor) => factor.status === "verified");

  if (verified) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={t("mfa.enrolledTitle")} />
        <p className="text-muted-foreground">{t("mfa.enrolledBody")}</p>
        <TotpCodeForm factorId={verified.id} next={next} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("mfa.setupTitle")} />
      <p className="text-muted-foreground">{t("mfa.whyRequired")}</p>
      <TotpSetup next={next} />
    </div>
  );
}
