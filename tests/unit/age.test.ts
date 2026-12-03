import { describe, expect, it } from "vitest";

import { calculateAge, formatPediatricAge } from "@/lib/clinical/age";

describe("calculateAge", () => {
  it("is zero on the day of birth", () => {
    expect(calculateAge("2026-12-03", "2026-12-03")).toEqual({
      years: 0,
      months: 0,
      days: 0,
      totalMonths: 0,
      totalDays: 0,
    });
  });

  it("counts completed years, months and days", () => {
    expect(calculateAge("2024-08-10", "2026-12-03")).toMatchObject({
      years: 2,
      months: 3,
      days: 23,
      totalMonths: 27,
    });
  });

  it("completes a month on the birth day-of-month, not before", () => {
    expect(calculateAge("2026-01-15", "2026-02-14").totalMonths).toBe(0);
    expect(calculateAge("2026-01-15", "2026-02-15").totalMonths).toBe(1);
  });

  it("handles a child born on the 31st in shorter months", () => {
    expect(calculateAge("2026-01-31", "2026-02-27").totalMonths).toBe(0);
    expect(calculateAge("2026-01-31", "2026-02-28")).toMatchObject({
      totalMonths: 1,
      days: 0,
    });
    expect(calculateAge("2026-01-31", "2026-03-30")).toMatchObject({
      totalMonths: 1,
      days: 30,
    });
    expect(calculateAge("2026-01-31", "2026-03-31")).toMatchObject({
      totalMonths: 2,
      days: 0,
    });
  });

  it("handles leap-day birthdays", () => {
    expect(calculateAge("2024-02-29", "2025-02-27").years).toBe(0);
    expect(calculateAge("2024-02-29", "2025-02-28").years).toBe(1);
    expect(calculateAge("2024-02-29", "2028-02-29").years).toBe(4);
  });

  it("rejects a date before birth and malformed dates", () => {
    expect(() => calculateAge("2026-12-03", "2026-12-02")).toThrow(RangeError);
    expect(() => calculateAge("2026-02-30", "2026-12-02")).toThrow(RangeError);
    expect(() => calculateAge("03/12/2026", "2026-12-02")).toThrow(RangeError);
  });
});

describe("formatPediatricAge", () => {
  const cases: [string, string, string][] = [
    ["2026-12-03", "2026-12-03", "0 d"],
    ["2026-11-28", "2026-12-03", "5 d"],
    ["2026-11-20", "2026-12-03", "13 d"],
    ["2026-11-19", "2026-12-03", "2 wk"],
    ["2026-11-12", "2026-12-03", "3 wk"],
    ["2026-09-04", "2026-12-03", "12 wk"],
    ["2026-09-03", "2026-12-03", "3 mo"],
    ["2026-05-03", "2026-12-03", "7 mo"],
    ["2024-12-04", "2026-12-03", "23 mo"],
    ["2024-12-03", "2026-12-03", "2 y"],
    ["2024-08-03", "2026-12-03", "2 y 4 mo"],
    ["2010-01-15", "2026-12-03", "16 y 10 mo"],
  ];

  it.each(cases)("born %s, seen %s → %s", (dob, on, expected) => {
    expect(formatPediatricAge(dob, on)).toBe(expected);
  });

  it("uses the unit labels it is given", () => {
    expect(
      formatPediatricAge("2024-08-03", "2026-12-03", {
        day: "araw",
        week: "linggo",
        month: "buwan",
        year: "taon",
      }),
    ).toBe("2 taon 4 buwan");
  });
});
