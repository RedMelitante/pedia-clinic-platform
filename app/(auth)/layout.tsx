import { t } from "@/lib/i18n";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 p-4 sm:p-6">
      <p className="text-center text-xl font-semibold">{t("app.name")}</p>
      {children}
    </main>
  );
}
