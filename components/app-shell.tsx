import type { ReactNode } from "react";

import { AccountMenu } from "@/components/account-menu";
import { MobileNav } from "@/components/mobile-nav";
import { NavList } from "@/components/nav-list";
import { t } from "@/lib/i18n";

type Props = {
  clinicId: string;
  clinicName: string;
  displayName: string;
  clinics: { clinicId: string; clinicName: string }[];
  children: ReactNode;
};

/**
 * Layout inside a clinic (CLAUDE.md rule 9, tablet first):
 * - landscape tablets and desktops (>= 1024px wide): fixed side rail
 * - portrait tablets and phones: top bar with a slide-in menu
 */
export function AppShell({
  clinicId,
  clinicName,
  displayName,
  clinics,
  children,
}: Props) {
  const menu = <AccountMenu displayName={displayName} clinics={clinics} />;

  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <header className="sticky top-0 z-40 flex h-14 items-center gap-2 border-b bg-card px-2 lg:hidden print:hidden">
        <MobileNav clinicId={clinicId} clinicName={clinicName} />
        <span className="min-w-0 flex-1 truncate text-base font-semibold">
          {clinicName}
        </span>
        {menu}
      </header>

      <aside className="hidden w-64 shrink-0 border-r bg-card lg:block print:hidden">
        <div className="sticky top-0 flex flex-col gap-4 p-4">
          <div className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate px-3 text-lg font-semibold">
              {clinicName}
            </span>
            {menu}
          </div>
          <nav aria-label={t("nav.label")}>
            <NavList clinicId={clinicId} />
          </nav>
        </div>
      </aside>

      <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
    </div>
  );
}
