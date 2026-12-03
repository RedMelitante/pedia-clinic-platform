"use client";

import { useTransition } from "react";

import { Button } from "@/components/ui/button";
import { t, type StringKey } from "@/lib/i18n";

/** Records the print in the audit log, then opens the browser's print dialog. */
export function PrintButton({
  onPrint,
  label = "common.print",
}: {
  onPrint: () => Promise<void>;
  label?: StringKey;
}) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      type="button"
      variant="outline"
      disabled={pending}
      className="print:hidden"
      onClick={() =>
        startTransition(async () => {
          await onPrint();
          window.print();
        })
      }
    >
      {t(label)}
    </Button>
  );
}
