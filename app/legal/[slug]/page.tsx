import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";

// TODO(legal adviser): replace these placeholders with the reviewed privacy
// notice, terms of use and Data Processing Agreement (docs/DECISIONS.md,
// "Still open"). No legal text is written here on purpose.
const PAGES = ["privacy", "terms", "dpa"] as const;
type Slug = (typeof PAGES)[number];
const isSlug = (value: string): value is Slug =>
  (PAGES as readonly string[]).includes(value);

export async function generateMetadata({
  params,
}: PageProps<"/legal/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  return { title: isSlug(slug) ? t(`legal.${slug}`) : undefined };
}

export default async function LegalPage({ params }: PageProps<"/legal/[slug]">) {
  const { slug } = await params;
  if (!isSlug(slug)) notFound();
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-6 p-4 sm:p-6">
      <p className="text-xl font-semibold">{t("app.name")}</p>
      <h1 className="text-2xl font-semibold tracking-tight">{t(`legal.${slug}`)}</h1>
      <div
        role="note"
        className="rounded-md border border-dashed p-4"
        data-testid="legal-placeholder"
      >
        <p className="font-semibold">{t("legal.placeholderTitle")}</p>
        <p className="mt-2">{t("legal.placeholder")}</p>
      </div>
      <nav className="flex flex-wrap gap-2">
        {PAGES.filter((page) => page !== slug).map((page) => (
          <Button key={page} asChild variant="outline">
            <Link href={`/legal/${page}`}>{t(`legal.${page}`)}</Link>
          </Button>
        ))}
        <Button asChild variant="outline">
          <Link href="/sign-in">{t("legal.back")}</Link>
        </Button>
      </nav>
    </main>
  );
}
