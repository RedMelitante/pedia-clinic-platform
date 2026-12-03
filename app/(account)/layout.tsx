import Link from "next/link";

import { AccountMenu } from "@/components/account-menu";
import { requireUser } from "@/lib/auth";
import { t } from "@/lib/i18n";

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  await requireUser();

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-40 flex h-14 items-center gap-2 border-b bg-card px-4">
        <Link
          href="/clinics"
          className="flex min-h-11 flex-1 items-center text-base font-semibold"
        >
          {t("app.name")}
        </Link>
        <AccountMenu />
      </header>
      <main className="mx-auto w-full max-w-2xl flex-1 p-4 sm:p-6">{children}</main>
    </div>
  );
}
