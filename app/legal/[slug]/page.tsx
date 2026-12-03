import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";
import { legalEn, type LegalSlug } from "@/lib/i18n/legal-en";
import { formatPlainDate } from "@/lib/time";

// TODO(legal adviser): the texts in lib/i18n/legal-en.ts are drafts for the
// adviser to edit (docs/DECISIONS.md D67). Each page shows a draft warning
// until its document is marked "final" there with the adviser's name.
const PAGES = ["privacy", "terms", "dpa"] as const satisfies readonly LegalSlug[];
const isSlug = (value: string): value is LegalSlug =>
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
  const document = legalEn[slug];
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-6 p-4 sm:p-6">
      <p className="text-xl font-semibold">{t("app.name")}</p>
      <h1 className="text-2xl font-semibold tracking-tight">{t(`legal.${slug}`)}</h1>
      {document.status === "final" && document.reviewedBy && document.effectiveDate ? (
        <p className="text-sm text-muted-foreground" data-testid="legal-final">
          {t("legal.effective", { date: formatPlainDate(document.effectiveDate) })}
        </p>
      ) : (
        <div
          role="note"
          className="rounded-md border border-dashed p-4"
          data-testid="legal-draft"
        >
          <p className="font-semibold">{t("legal.draftTitle")}</p>
          <p className="mt-2">{t("legal.draft")}</p>
        </div>
      )}
      <article className="flex flex-col gap-6">
        <div className="flex flex-col gap-3">
          {document.intro.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </div>
        {document.sections.map((section) => (
          <section key={section.heading} className="flex flex-col gap-3">
            <h2 className="text-lg font-semibold">{section.heading}</h2>
            {section.paragraphs.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </section>
        ))}
      </article>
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
