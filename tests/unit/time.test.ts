import { describe, expect, it } from "vitest";

import {
  formatManilaDate,
  formatManilaDateTime,
  formatPlainDate,
  manilaIsoDate,
} from "@/lib/time";

// The test process runs in America/Los_Angeles (see vitest.config.ts) to prove
// that nothing depends on the machine's own timezone.
describe("Manila display of UTC timestamps", () => {
  it("shows a UTC timestamp in Asia/Manila (UTC+8)", () => {
    expect(formatManilaDateTime("2026-12-03T11:30:00Z")).toMatch(
      /^Dec 3, 2026, 7:30\sPM$/,
    );
  });

  it("rolls over to the next Manila day late in the UTC evening", () => {
    // 16:30 UTC on 3 Dec is 00:30 on 4 Dec in Manila.
    expect(formatManilaDate("2026-12-03T16:30:00Z")).toBe("Dec 4, 2026");
    expect(manilaIsoDate("2026-12-03T16:30:00Z")).toBe("2026-12-04");
  });

  it("accepts Date objects", () => {
    expect(manilaIsoDate(new Date(Date.UTC(2026, 0, 1, 0, 0)))).toBe("2026-01-01");
  });

  it("rejects an invalid timestamp", () => {
    expect(() => formatManilaDate("not a date")).toThrow(RangeError);
  });
});

describe("plain calendar dates (dates of birth)", () => {
  it("formats without shifting the day in any timezone", () => {
    expect(formatPlainDate("2024-02-29")).toBe("Feb 29, 2024");
    expect(formatPlainDate("2026-01-01")).toBe("Jan 1, 2026");
  });

  it("rejects timestamps and impossible dates", () => {
    expect(() => formatPlainDate("2026-01-01T00:00:00Z")).toThrow(RangeError);
    expect(() => formatPlainDate("2025-02-29")).toThrow(RangeError);
    expect(() => formatPlainDate("2026-13-01")).toThrow(RangeError);
  });
});
