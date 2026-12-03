import { Suspense, type ReactNode } from "react";

import { MobileNav } from "@/components/mobile-nav";
import { NavList } from "@/components/nav-list";
import { t } from "@/lib/i18n";

/**
 * Base layout (CLAUDE.md rule 9, tablet first):
 * - landscape tablets and desktops (>= 1024px wide): fixed side rail
 * - portrait tablets and phones: top bar with a slide-in menu
 */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <header className="sticky top-0 z-40 flex h-14 items-center gap-2 border-b bg-card px-2 lg:hidden">
        <Suspense>
          <MobileNav />
        </Suspense>
        <span className="text-base font-semibold">{t("app.name")}</span>
      </header>

      <aside className="hidden w-64 shrink-0 border-r bg-card lg:block">
        <div className="sticky top-0 flex flex-col gap-4 p-4">
          <span className="px-3 text-lg font-semibold">{t("app.name")}</span>
          <nav aria-label={t("nav.label")}>
            <Suspense>
              <NavList />
            </Suspense>
          </nav>
        </div>
      </aside>

      <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
    </div>
  );
}
