import { describe, expect, it } from "vitest";

import { interpolate, t } from "@/lib/i18n";
import { en } from "@/lib/i18n/en";

describe("t", () => {
  it("returns the string for a dotted key", () => {
    expect(t("nav.patients")).toBe(en.nav.patients);
    expect(t("app.name")).toBe(en.app.name);
  });
});

describe("interpolate", () => {
  it("fills placeholders", () => {
    expect(interpolate("{count} of {total}", { count: 2, total: 5 })).toBe("2 of 5");
  });

  it("leaves a placeholder alone when no value is given", () => {
    expect(interpolate("Hello {name}", {})).toBe("Hello {name}");
    expect(interpolate("Hello {name}")).toBe("Hello {name}");
  });

  it("does not read inherited object properties", () => {
    expect(interpolate("{toString}", {})).toBe("{toString}");
  });
});

describe("dictionary", () => {
  it("has no empty strings", () => {
    const empty: string[] = [];
    const walk = (node: unknown, path: string) => {
      if (typeof node === "string") {
        if (node.trim() === "") empty.push(path);
      } else if (node && typeof node === "object") {
        for (const [key, value] of Object.entries(node)) walk(value, `${path}.${key}`);
      }
    };
    walk(en, "en");
    expect(empty).toEqual([]);
  });
});
