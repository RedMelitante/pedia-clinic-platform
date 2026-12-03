import type { ClinicRole } from "@/lib/validation/clinic";

/** Roles that must use two-step sign-in (docs/ARCHITECTURE.md §6). */
export const MFA_REQUIRED_ROLES: readonly ClinicRole[] = ["owner", "doctor"];

export function hasAnyRole(
  roles: readonly ClinicRole[],
  wanted: readonly ClinicRole[],
): boolean {
  return roles.some((role) => wanted.includes(role));
}

export function requiresMfa(roles: readonly ClinicRole[]): boolean {
  return hasAnyRole(roles, MFA_REQUIRED_ROLES);
}

/**
 * Who may write clinical data (docs/DECISIONS.md D1). The database enforces
 * the same rules with RLS; these helpers only decide what the UI offers.
 */
export const can = {
  /** Booking and the queue are front-desk work: every active member may do it. */
  manageSchedule: (roles: readonly ClinicRole[]) =>
    hasAnyRole(roles, ["owner", "doctor", "secretary"]),
  seePatients: (roles: readonly ClinicRole[]) => hasAnyRole(roles, ["doctor"]),
  manageClinic: (roles: readonly ClinicRole[]) => hasAnyRole(roles, ["owner"]),
  recordVitals: (roles: readonly ClinicRole[]) =>
    hasAnyRole(roles, ["doctor", "secretary"]),
  recordClinicDose: (roles: readonly ClinicRole[]) => hasAnyRole(roles, ["doctor"]),
  encodeHistoricalDose: (roles: readonly ClinicRole[]) =>
    hasAnyRole(roles, ["doctor", "secretary"]),
  /** Charges and payments are front-desk work; solo doctors collect too. */
  manageBilling: (roles: readonly ClinicRole[]) =>
    hasAnyRole(roles, ["owner", "doctor", "secretary"]),
  manageHmos: (roles: readonly ClinicRole[]) => hasAnyRole(roles, ["owner", "secretary"]),
  seeReports: (roles: readonly ClinicRole[]) => hasAnyRole(roles, ["owner", "doctor"]),
  writeClinicalNotes: (roles: readonly ClinicRole[]) => hasAnyRole(roles, ["doctor"]),
};
