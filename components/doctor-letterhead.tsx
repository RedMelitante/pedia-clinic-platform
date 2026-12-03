import { t } from "@/lib/i18n";

export type DoctorHeader = {
  fullName: string;
  specialty: string | null;
  prcNo: string | null;
  ptrNo: string | null;
  s2No: string | null;
};

/** Top of a prescription or certificate: the doctor and the clinic. */
export function DoctorLetterhead({
  doctor,
  clinic,
}: {
  doctor: DoctorHeader;
  clinic: { name: string; address: string | null; phone: string | null };
}) {
  return (
    <div
      className="border-b-2 border-foreground pb-3 text-center"
      data-testid="letterhead"
    >
      <p className="text-xl font-semibold">{doctor.fullName}</p>
      {doctor.specialty ? <p>{doctor.specialty}</p> : null}
      <p className="mt-1 font-medium">{clinic.name}</p>
      <p className="text-sm">
        {[clinic.address, clinic.phone].filter(Boolean).join(" · ")}
      </p>
    </div>
  );
}

/** Signature area with the licence numbers a Philippine prescription carries. */
export function SignatureBlock({
  doctor,
  signatureUrl,
  showS2 = false,
}: {
  doctor: DoctorHeader;
  signatureUrl?: string;
  showS2?: boolean;
}) {
  return (
    <div className="mt-10 ml-auto w-64 text-sm" data-testid="signature-block">
      <div className="flex h-16 items-end justify-center">
        {signatureUrl ? (
          // A short-lived signed link to a private file; next/image cannot optimise it.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={signatureUrl}
            alt={t("prescriptions.signatureLine")}
            className="max-h-16"
          />
        ) : null}
      </div>
      <div className="border-t border-foreground pt-1 text-center">
        <p className="font-semibold">{doctor.fullName}</p>
        {doctor.prcNo ? <p>{t("prescriptions.licence", { prc: doctor.prcNo })}</p> : null}
        {doctor.ptrNo ? <p>{t("prescriptions.ptr", { ptr: doctor.ptrNo })}</p> : null}
        {showS2 && doctor.s2No ? (
          <p>{t("prescriptions.s2", { s2: doctor.s2No })}</p>
        ) : null}
      </div>
    </div>
  );
}
