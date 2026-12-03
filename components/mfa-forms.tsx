"use client";

import { useActionState } from "react";

import { startTotpEnrolment, verifyTotp, type TotpEnrolment } from "@/app/actions/auth";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";

export function TotpCodeForm({ factorId, next }: { factorId: string; next: string }) {
  return (
    <ActionForm action={verifyTotp} submitLabel="mfa.verify">
      <input type="hidden" name="factorId" value={factorId} />
      <input type="hidden" name="next" value={next} />
      <Field
        name="code"
        label={t("mfa.code")}
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9 ]*"
        maxLength={7}
        required
        className="max-w-40 text-lg tracking-widest"
      />
    </ActionForm>
  );
}

const idle: TotpEnrolment = { status: "idle" };

/** Explicit "set up" step, so the setup key stays stable while the user types the code. */
export function TotpSetup({ next }: { next: string }) {
  const [enrolment, start, pending] = useActionState(startTotpEnrolment, idle);

  if (enrolment.status !== "ready") {
    return (
      <form action={start} className="flex flex-col gap-4">
        {enrolment.status === "error" ? <p role="alert">{t("errors.generic")}</p> : null}
        <div>
          <Button type="submit" disabled={pending}>
            {t("mfa.start")}
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <ol className="flex list-decimal flex-col gap-4 pl-5">
        <li>{t("mfa.setupStep1")}</li>
        <li>
          {t("mfa.setupStep2")}
          {/* eslint-disable-next-line @next/next/no-img-element -- inline data URI from Supabase Auth */}
          <img
            src={enrolment.qrCode}
            alt={t("mfa.qrAlt")}
            width={192}
            height={192}
            className="mt-3 rounded-md border bg-white p-2"
          />
          <p className="mt-3 text-sm">
            {t("mfa.setupKey")}:{" "}
            <code className="font-mono break-all select-all" data-testid="totp-secret">
              {enrolment.secret}
            </code>
          </p>
        </li>
        <li>{t("mfa.setupStep3")}</li>
      </ol>
      <TotpCodeForm factorId={enrolment.factorId} next={next} />
    </div>
  );
}
