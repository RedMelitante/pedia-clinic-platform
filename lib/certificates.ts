/**
 * Certificate wording. The built-in texts are plain starting points that a
 * clinic's doctors can replace in Settings. The doctor always reviews and
 * edits the text before issuing. See docs/DECISIONS.md D50 (needs review).
 */
export const CERTIFICATE_TYPES = ["med_cert", "fit_to_school", "clearance"] as const;
export type CertificateType = (typeof CERTIFICATE_TYPES)[number];

export const PLACEHOLDERS = [
  "patient_name",
  "age",
  "sex",
  "date_of_birth",
  "date",
  "diagnosis",
  "clinic_name",
  "doctor_name",
] as const;
export type Placeholder = (typeof PLACEHOLDERS)[number];

export const DEFAULT_CERTIFICATES: Record<CertificateType, string> = {
  med_cert: [
    "This is to certify that {patient_name}, {age}, {sex}, was seen and examined at {clinic_name} on {date}.",
    "Diagnosis / impression: {diagnosis}",
    "Remarks:",
    "This certificate is issued at the request of the parent or guardian.",
  ].join("\n\n"),
  fit_to_school: [
    "This is to certify that {patient_name}, {age}, {sex}, was seen and examined at {clinic_name} on {date}.",
    "On examination today, the child is fit to attend school.",
    "Remarks:",
    "This certificate is issued at the request of the parent or guardian.",
  ].join("\n\n"),
  clearance: [
    "This is to certify that {patient_name}, {age}, {sex}, was seen and examined at {clinic_name} on {date}.",
    "The child is cleared for:",
    "Remarks:",
    "This certificate is issued at the request of the parent or guardian.",
  ].join("\n\n"),
};

/** Replace `{placeholders}` with chart values. Unknown or empty ones are left blank. */
export function fillTemplate(
  template: string,
  values: Partial<Record<Placeholder, string>>,
): string {
  return template.replace(/\{([a-z_]+)\}/g, (whole, name: string) =>
    (PLACEHOLDERS as readonly string[]).includes(name)
      ? (values[name as Placeholder] ?? "")
      : whole,
  );
}
