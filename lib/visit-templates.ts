import type { VisitType } from "@/lib/validation/appointment";

export type TemplateSection = { key: string; label: string };
export type NoteSection = TemplateSection & { text: string };

/**
 * Built-in headings for a new visit note. Headings only: they hold no
 * clinical content, checklists or values. A clinic can replace them in
 * Settings (stored in `visit_templates`). See docs/DECISIONS.md D30.
 */
export const DEFAULT_TEMPLATES: Record<VisitType, TemplateSection[]> = {
  sick: [
    { key: "complaint", label: "Chief complaint" },
    { key: "history", label: "History" },
    { key: "exam", label: "Physical exam" },
    { key: "assessment", label: "Assessment" },
    { key: "plan", label: "Plan" },
  ],
  well_child: [
    { key: "concerns", label: "Parent concerns" },
    { key: "history", label: "Interval history" },
    { key: "feeding", label: "Feeding" },
    { key: "development", label: "Development" },
    { key: "exam", label: "Physical exam" },
    { key: "assessment", label: "Assessment" },
    { key: "plan", label: "Plan" },
  ],
  vaccine_only: [
    { key: "check", label: "Pre-vaccination check" },
    { key: "notes", label: "Notes" },
    { key: "plan", label: "Plan" },
  ],
  follow_up: [
    { key: "history", label: "Interval history" },
    { key: "exam", label: "Physical exam" },
    { key: "assessment", label: "Assessment" },
    { key: "plan", label: "Plan" },
  ],
};

/** Read sections out of stored JSON, ignoring anything malformed. */
export function parseSections(value: unknown): TemplateSection[] {
  if (!Array.isArray(value)) return [];
  const sections: TemplateSection[] = [];
  for (const item of value) {
    if (
      item &&
      typeof item === "object" &&
      typeof (item as { key?: unknown }).key === "string" &&
      typeof (item as { label?: unknown }).label === "string"
    ) {
      const { key, label } = item as TemplateSection;
      sections.push({ key, label });
    }
  }
  return sections;
}

export function parseNote(value: unknown): NoteSection[] {
  if (!value || typeof value !== "object") return [];
  const raw = (value as { sections?: unknown }).sections;
  if (!Array.isArray(raw)) return [];
  return parseSections(raw).map((section, index) => {
    const text = (raw[index] as { text?: unknown }).text;
    return { ...section, text: typeof text === "string" ? text : "" };
  });
}

/** The clinic's own headings for a visit type, or the built-in ones. */
export function resolveTemplate(
  visitType: VisitType,
  clinicSections?: unknown,
): TemplateSection[] {
  const own = parseSections(clinicSections);
  return own.length > 0 ? own : DEFAULT_TEMPLATES[visitType];
}

/** An empty note with the template's headings copied in. */
export function blankNote(sections: TemplateSection[]): { sections: NoteSection[] } {
  return { sections: sections.map((section) => ({ ...section, text: "" })) };
}

/** Turn "one heading per line" text into template sections. */
export function sectionsFromLines(text: string): TemplateSection[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((label, index) => ({ key: `s${index + 1}`, label }));
}
