import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { auditPrint } from "@/app/actions/print";
import { DoctorLetterhead, SignatureBlock } from "@/components/doctor-letterhead";
import { PrintButton } from "@/components/print-button";
import { Button } from "@/components/ui/button";
import { recordAudit } from "@/lib/audit";
import { requireClinic } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { loadDoctorHeader } from "@/lib/queries";
import { formatManilaDate } from "@/lib/time";
import { uuidSchema } from "@/lib/validation/common";

export const metadata: Metadata = { title: t("documents.title") };

export default async function DocumentPage({
  params,
}: PageProps<"/c/[clinicId]/patients/[patientId]/documents/[documentId]">) {
  const { clinicId, patientId, documentId } = await params;
  if (
    !uuidSchema.safeParse(patientId).success ||
    !uuidSchema.safeParse(documentId).success
  )
    notFound();
  const { supabase, user, clinic } = await requireClinic(clinicId);

  const { data: doc } = await supabase
    .from("documents")
    .select("id, type, title, body, issued_by, issued_at")
    .eq("id", documentId)
    .eq("clinic_id", clinicId)
    .eq("patient_id", patientId)
    .is("deleted_at", null)
    .maybeSingle();
  if (!doc) notFound();
  const base = `/c/${clinicId}/patients/${patientId}`;
  if (doc.type === "attachment") redirect(`${base}/documents/${documentId}/file`);

  await recordAudit(supabase, {
    clinicId,
    action: "view",
    entity: "documents",
    entityId: documentId,
  });
  const header = await loadDoctorHeader(supabase, doc.issued_by, user.id);
  const printAction = auditPrint.bind(null, clinicId, "documents", documentId);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <h1 className="text-2xl font-semibold tracking-tight">
          {t(`documents.types.${doc.type}`)}
        </h1>
        <div className="flex flex-wrap gap-2">
          <PrintButton onPrint={printAction} />
          <Button asChild variant="outline">
            <Link href={base}>{t("visits.backToPatient")}</Link>
          </Button>
        </div>
      </div>
      <article
        className="rounded-lg border bg-card p-6 print:border-0 print:p-0"
        data-testid="certificate-sheet"
      >
        {header ? <DoctorLetterhead doctor={header.doctor} clinic={clinic} /> : null}
        <h2 className="mt-6 text-center text-xl font-semibold tracking-wide uppercase">
          {doc.title}
        </h2>
        <p className="mt-4 text-right text-sm">{formatManilaDate(doc.issued_at)}</p>
        <p className="mt-6 leading-relaxed whitespace-pre-wrap">{doc.body}</p>
        {header ? (
          <SignatureBlock doctor={header.doctor} signatureUrl={header.signatureUrl} />
        ) : null}
      </article>
    </div>
  );
}
