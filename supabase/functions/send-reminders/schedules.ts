// Signed-off immunization schedules for vaccine reminders.
//
// TODO(pediatrician sign-off): this list is empty on purpose. No DOH or
// PPS/PIDSP schedule has been added to reference-data/immunization/ and
// signed off yet (docs/CLINICAL_DATA.md), so the job sends no vaccine
// reminders. When a schedule file is signed off, import it here, for example:
//
//   import nip from "../../../reference-data/immunization/<file>.json" with { type: "json" };
//   export const SIGNED_OFF_SCHEDULES = [nip];
//
// Only list files that have an entry in reference-data/SIGNOFF.json.
export const SIGNED_OFF_SCHEDULES: never[] = [];
