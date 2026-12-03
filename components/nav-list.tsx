"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { navItems } from "@/components/nav-items";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const itemClass =
  "flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";

export function NavList({
  clinicId,
  onNavigate,
}: {
  clinicId: string;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const base = `/c/${clinicId}`;

  return (
    <ul className="flex flex-col gap-1">
      {navItems.map(({ labelKey, icon: Icon, path }) => {
        const label = t(labelKey);
        if (path === undefined) {
          return (
            <li key={labelKey}>
              <span
                aria-disabled="true"
                className={cn(itemClass, "text-muted-foreground/70")}
              >
                <Icon aria-hidden className="size-5 shrink-0" />
                <span className="flex-1">{label}</span>
                <span className="text-xs font-normal whitespace-nowrap">
                  {t("nav.comingSoon")}
                </span>
              </span>
            </li>
          );
        }
        const href = `${base}${path}`;
        const active = path === "" ? pathname === base : pathname.startsWith(href);
        return (
          <li key={labelKey}>
            <Link
              href={href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                itemClass,
                active
                  ? "bg-accent text-accent-foreground"
                  : "text-foreground hover:bg-accent/60",
              )}
            >
              <Icon aria-hidden className="size-5 shrink-0" />
              {label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
