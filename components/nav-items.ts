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
  /** Path inside the clinic, e.g. "/settings". Undefined until the section is built. */
  path?: string;
};

export const navItems: NavItem[] = [
  { labelKey: "nav.today", icon: ClipboardList, path: "" },
  { labelKey: "nav.patients", icon: Users, path: "/patients" },
  { labelKey: "nav.appointments", icon: CalendarDays, path: "/appointments" },
  { labelKey: "nav.reports", icon: BarChart3, path: "/reports" },
  { labelKey: "nav.settings", icon: Settings, path: "/settings" },
];
