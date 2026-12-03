import {
  BarChart3,
  CalendarDays,
  ClipboardList,
  Settings,
  Users,
  type LucideIcon,
} from "lucide-react";

import type { StringKey } from "@/lib/i18n";

export type NavItem = {
  labelKey: StringKey;
  icon: LucideIcon;
  /** Undefined until the section is built in its milestone. */
  href?: string;
};

export const navItems: NavItem[] = [
  { labelKey: "nav.today", icon: ClipboardList, href: "/" },
  { labelKey: "nav.patients", icon: Users },
  { labelKey: "nav.appointments", icon: CalendarDays },
  { labelKey: "nav.reports", icon: BarChart3 },
  { labelKey: "nav.settings", icon: Settings },
];
