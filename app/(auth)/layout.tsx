import Link from "next/link";

import { t } from "@/lib/i18n";

const linkClass =
  "inline-flex min-h-11 min-w-11 items-center justify-center px-2 text-sm text-muted-foreground underline-offset-4 hover:underline";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 p-4 sm:p-6">
      <p className="text-center text-xl font-semibold">{t("app.name")}</p>
      {children}
      <nav className="flex flex-wrap justify-center gap-x-2">
        <Link href="/legal/privacy" className={linkClass}>
          {t("legal.privacy")}
        </Link>
        <Link href="/legal/terms" className={linkClass}>
          {t("legal.terms")}
        </Link>
      </nav>
    </main>
  );
}
