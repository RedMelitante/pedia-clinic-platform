import { describe, expect, it } from "vitest";

import {
  addDays,
  formatManilaTime,
  formatWeekday,
  isIsoDate,
  manilaDateTimeToUtc,
  manilaDayRangeUtc,
  minutesSince,
  startOfWeek,
} from "@/lib/time";
import {
  addToQueueSchema,
  bookAppointmentSchema,
  queueStatusSchema,
} from "@/lib/validation/appointment";

const ID = "7d5f6a52-5a0e-4c0e-9d3c-0d8f5b3c2a11";

describe("schedule time helpers", () => {
  it("turns a Manila date and time into the UTC instant (UTC+8, no DST)", () => {
    expect(manilaDateTimeToUtc("2026-12-03", "09:30").toISOString()).toBe(
      "2026-12-03T01:30:00.000Z",
    );
    expect(manilaDateTimeToUtc("2026-12-03", "07:00").toISOString()).toBe(
      "2026-12-02T23:00:00.000Z",
    );
    expect(() => manilaDateTimeToUtc("2026-12-03", "25:00")).toThrow(RangeError);
    expect(() => manilaDateTimeToUtc("2026-02-30", "09:00")).toThrow(RangeError);
  });

  it("shows clock time in Manila", () => {
    expect(formatManilaTime("2026-12-03T01:30:00Z")).toMatch(/^9:30\sAM$/i);
  });

  it("gives the UTC range of a Manila day and week", () => {
    expect(manilaDayRangeUtc("2026-12-03")).toEqual({
      start: "2026-12-02T16:00:00.000Z",
      end: "2026-12-03T16:00:00.000Z",
    });
    expect(manilaDayRangeUtc("2026-11-30", 7).end).toBe("2026-12-06T16:00:00.000Z");
  });

  it("does calendar arithmetic across months and years", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
    expect(startOfWeek("2026-12-03")).toBe("2026-11-30");
    expect(startOfWeek("2026-12-06")).toBe("2026-11-30");
    expect(startOfWeek("2026-11-30")).toBe("2026-11-30");
    expect(formatWeekday("2026-12-03")).toContain("Thu");
  });

  it("validates calendar dates", () => {
    expect(isIsoDate("2026-12-03")).toBe(true);
    expect(isIsoDate("2026-13-01")).toBe(false);
    expect(isIsoDate("2026-02-30")).toBe(false);
    expect(isIsoDate("03/12/2026")).toBe(false);
  });

  it("counts waiting minutes and never goes negative", () => {
    const now = new Date("2026-12-03T02:00:00Z");
    expect(minutesSince("2026-12-03T01:47:30Z", now)).toBe(12);
    expect(minutesSince("2026-12-03T02:05:00Z", now)).toBe(0);
  });
});

describe("appointment validation", () => {
  const valid = {
    clinicId: ID,
    doctorId: ID,
    patientIds: [ID],
    date: "2026-12-03",
    time: "09:30",
    durationMinutes: "15",
    visitType: "well_child",
    notes: "",
  };

  it("accepts a booking and coerces the length", () => {
    const parsed = bookAppointmentSchema.parse(valid);
    expect(parsed.durationMinutes).toBe(15);
    expect(parsed.notes).toBeUndefined();
  });

  it("requires a child, a doctor, a real date and time", () => {
    expect(bookAppointmentSchema.safeParse({ ...valid, patientIds: [] }).success).toBe(
      false,
    );
    expect(bookAppointmentSchema.safeParse({ ...valid, doctorId: "" }).success).toBe(
      false,
    );
    expect(
      bookAppointmentSchema.safeParse({ ...valid, date: "2026-02-30" }).success,
    ).toBe(false);
    expect(bookAppointmentSchema.safeParse({ ...valid, time: "9:30am" }).success).toBe(
      false,
    );
    expect(
      bookAppointmentSchema.safeParse({ ...valid, durationMinutes: "500" }).success,
    ).toBe(false);
    expect(
      bookAppointmentSchema.safeParse({ ...valid, visitType: "other" }).success,
    ).toBe(false);
  });

  it("treats blank doctor and appointment as not set for walk-ins", () => {
    const parsed = addToQueueSchema.parse({
      clinicId: ID,
      patientId: ID,
      visitType: "sick",
      doctorId: "",
      appointmentId: "",
    });
    expect(parsed.doctorId).toBeUndefined();
    expect(parsed.appointmentId).toBeUndefined();
  });

  it("only allows known queue statuses", () => {
    expect(
      queueStatusSchema.safeParse({ clinicId: ID, entryId: ID, status: "billing" })
        .success,
    ).toBe(true);
    expect(
      queueStatusSchema.safeParse({ clinicId: ID, entryId: ID, status: "lost" }).success,
    ).toBe(false);
  });
});
