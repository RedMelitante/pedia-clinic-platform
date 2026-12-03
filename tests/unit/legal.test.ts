import { describe, expect, it } from "vitest";

import { legalEn } from "@/lib/i18n/legal-en";

describe("legal documents", () => {
  it("has text for every page", () => {
    for (const [slug, document] of Object.entries(legalEn)) {
      expect(document.intro.length, slug).toBeGreaterThan(0);
      expect(document.sections.length, slug).toBeGreaterThan(5);
      for (const section of document.sections) {
        expect(section.heading.trim(), slug).not.toBe("");
        expect(section.paragraphs.length, `${slug} ${section.heading}`).toBeGreaterThan(
          0,
        );
        // Paragraphs are used as React keys, so they must differ.
        expect(new Set(section.paragraphs).size).toBe(section.paragraphs.length);
      }
    }
  });

  it("is only called final with a reviewer, a date and no blanks left", () => {
    for (const [slug, document] of Object.entries(legalEn)) {
      const text = [
        ...document.intro,
        ...document.sections.flatMap((section) => [
          section.heading,
          ...section.paragraphs,
        ]),
      ].join("\n");
      if (document.status === "final") {
        expect(document.reviewedBy?.trim(), slug).toBeTruthy();
        expect(document.effectiveDate, slug).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(text, `${slug} still has [BLANKS]`).not.toMatch(/\[[^\]]+\]/);
      } else {
        expect(document.reviewedBy, slug).toBeNull();
        expect(document.effectiveDate, slug).toBeNull();
      }
    }
  });
});
