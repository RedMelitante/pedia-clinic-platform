import { AppShell } from "@/components/app-shell";
import { listMemberships, requireClinic } from "@/lib/auth";

export default async function ClinicLayout({
  children,
  params,
}: LayoutProps<"/c/[clinicId]">) {
  const { clinicId } = await params;
  const { clinic, member } = await requireClinic(clinicId);
  const memberships = await listMemberships();

  return (
    <AppShell
      clinicId={clinic.id}
      clinicName={clinic.name}
      displayName={member.displayName}
      clinics={memberships
        .filter((membership) => membership.clinicId !== clinic.id)
        .map(({ clinicId, clinicName }) => ({ clinicId, clinicName }))}
    >
      {children}
    </AppShell>
  );
}
