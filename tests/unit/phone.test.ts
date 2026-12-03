import { describe, expect, it } from "vitest";

import { formatPhMobile, normalizePhMobile } from "@/lib/phone";

describe("normalizePhMobile", () => {
  it.each([
    "09170000001",
    "9170000001",
    "639170000001",
    "+639170000001",
    "+63 917 000 0001",
    "0917-000-0001",
    "(0917) 000 0001",
  ])("accepts %s", (input) => {
    expect(normalizePhMobile(input)).toBe("+639170000001");
  });

  it.each(["", "0917000000", "091700000012", "08170000001", "+19170000001", "landline"])(
    "rejects %s",
    (input) => {
      expect(normalizePhMobile(input)).toBeNull();
    },
  );
});

describe("formatPhMobile", () => {
  it("shows the local format", () => {
    expect(formatPhMobile("+639170000001")).toBe("0917 000 0001");
  });
});
