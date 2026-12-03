import { NextResponse } from "next/server";

import { recordAudit } from "@/lib/audit";
import { requireClinic } from "@/lib/auth";
import { uuidSchema } from "@/lib/validation/common";

const notFound = () => new NextResponse(null, { status: 404 });

/**
 * Opens an attachment. The file sits in a private bucket; this checks clinic
 * membership, audits the view, and sends the browser to a link that works
 * for one minute.
 */
export async function GET(
  _request: Request,
  {
    params,
  }: RouteContext<"/c/[clinicId]/patients/[patientId]/documents/[documentId]/file">,
) {
  const { clinicId, patientId, documentId } = await params;
  if (
    !uuidSchema.safeParse(patientId).success ||
    !uuidSchema.safeParse(documentId).success
  )
    return notFound();
  const { supabase } = await requireClinic(clinicId);

  const { data: doc } = await supabase
    .from("documents")
    .select("id, file_path")
    .eq("id", documentId)
    .eq("clinic_id", clinicId)
    .eq("patient_id", patientId)
    .eq("type", "attachment")
    .is("deleted_at", null)
    .maybeSingle();
  if (!doc?.file_path) return notFound();

  const { data: signed } = await supabase.storage
    .from("attachments")
    .createSignedUrl(doc.file_path, 60);
  if (!signed?.signedUrl) return notFound();

  await recordAudit(supabase, {
    clinicId,
    action: "view",
    entity: "documents",
    entityId: documentId,
  });
  return NextResponse.redirect(signed.signedUrl, 303);
}
