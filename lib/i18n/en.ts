/**
 * All user-facing strings live here (CLAUDE.md rule 10).
 * To add Filipino later: create `fil.ts` with the same shape and
 * select the dictionary in `lib/i18n/index.ts`.
 */
export const en = {
  app: {
    name: "Pedia Clinic",
    tagline: "Pediatric clinic platform",
  },
  common: {
    close: "Close",
  },
  nav: {
    label: "Main navigation",
    openMenu: "Open menu",
    menuTitle: "Menu",
    today: "Today",
    patients: "Patients",
    appointments: "Appointments",
    reports: "Reports",
    settings: "Settings",
    comingSoon: "Coming soon",
  },
  home: {
    title: "Today",
    foundationTitle: "Foundation is in place",
    foundationBody:
      "The project is set up. Sign-in, clinics and staff arrive in the next milestone.",
  },
  notFound: {
    title: "Page not found",
    body: "The page you are looking for does not exist.",
    back: "Back to Today",
  },
} as const;

export type Dictionary = typeof en;
