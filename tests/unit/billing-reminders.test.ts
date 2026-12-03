import { readFile } from "node:fs/promises";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { forecast, type Schedule } from "@/lib/clinical/immunization";
import { summarize } from "@/lib/billing";
import { createSemaphoreProvider, SEMAPHORE_URL } from "@/lib/messaging/semaphore";
import { centavosToInput, formatPesos, parsePesos } from "@/lib/money";
import {
  addDaysIso,
  DEFAULT_REMINDER_TEMPLATES,
  isWithinSendWindow,
  manilaDate,
  manilaDateAndTime,
  MAX_SMS_LENGTH,
  planAppointmentMessages,
  planVaccineMessages,
  REMINDER_PLACEHOLDERS,
  renderTemplate,
  type AppointmentCandidate,
  type VaccineCandidate,
} from "@/lib/reminders/plan";

describe("money in centavos", () => {
  it("reads what staff type", () => {
    expect(parsePesos("500")).toBe(50_000);
    expect(parsePesos("1,250.50")).toBe(125_050);
    expect(parsePesos("₱ 1 250.5")).toBe(125_050);
    expect(parsePesos("0.05")).toBe(5);
    expect(parsePesos("0")).toBe(0);
    // No floating point drift.
    expect(parsePesos("19.99")).toBe(1999);
    expect(parsePesos("1000000")).toBe(100_000_000);
  });

  it("rejects anything that is not a peso amount", () => {
    for (const bad of ["", "abc", "-5", "1.234", "1.2.3", "1e3", "1000000.01", ".50"]) {
      expect(parsePesos(bad), bad).toBeUndefined();
    }
  });

  it("formats pesos", () => {
    expect(formatPesos(0)).toBe("₱0.00");
    expect(formatPesos(5)).toBe("₱0.05");
    expect(formatPesos(125_050)).toBe("₱1,250.50");
    expect(formatPesos(100_000_000)).toBe("₱1,000,000.00");
    expect(formatPesos(-2_500)).toBe("-₱25.00");
    expect(centavosToInput(125_050)).toBe("1250.50");
    expect(parsePesos(centavosToInput(1999))).toBe(1999);
  });
});

describe("bill totals", () => {
  it("adds charges and payments and leaves out voided entries", () => {
    const totals = summarize(
      [
        { amount_centavos: 110_100, deleted_at: null },
        { amount_centavos: 10_000, deleted_at: null },
        { amount_centavos: 99_900, deleted_at: "2026-12-03T00:00:00Z" },
        { amount_centavos: null, deleted_at: null },
      ],
      [
        { amount_centavos: 50_000, method: "cash", deleted_at: null },
        { amount_centavos: 60_100, method: "hmo", deleted_at: null },
        { amount_centavos: 10_000, method: "gcash", deleted_at: "2026-12-03T00:00:00Z" },
      ],
    );
    expect(totals).toEqual({
      charged: 120_100,
      paid: 110_100,
      balance: 10_000,
      byMethod: { cash: 50_000, gcash: 0, maya: 0, card: 0, hmo: 60_100 },
      voided: 2,
    });
  });

  it("is zero for an empty bill", () => {
    expect(summarize([], [])).toMatchObject({ charged: 0, paid: 0, balance: 0 });
  });
});

// All numbers, keys and replies below are fake.
describe("Semaphore provider", () => {
  type Call = { url: string; body: string; headers: Record<string, string> };
  function fake(reply: {
    ok?: boolean;
    status?: number;
    json?: unknown;
    throws?: boolean;
  }) {
    const calls: Call[] = [];
    const provider = createSemaphoreProvider({
      apiKey: "fake-key",
      senderName: "FAKECLINIC",
      fetch: async (url, init) => {
        calls.push({ url, body: init.body, headers: init.headers });
        if (reply.throws) throw new Error("offline");
        return {
          ok: reply.ok ?? true,
          status: reply.status ?? 200,
          json: async () => {
            if (reply.json === "invalid") throw new Error("not json");
            return reply.json;
          },
        };
      },
    });
    return { provider, calls };
  }

  it("posts a form to Semaphore without the plus sign", async () => {
    const { provider, calls } = fake({ json: [{ message_id: 123, status: "Pending" }] });
    const result = await provider.send({ to: "+639170000001", body: "Hello & welcome" });
    expect(result).toEqual({ ok: true, id: "123", status: "queued" });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe(SEMAPHORE_URL);
    expect(calls[0]!.headers["Content-Type"]).toBe("application/x-www-form-urlencoded");
    const form = new URLSearchParams(calls[0]!.body);
    expect(form.get("apikey")).toBe("fake-key");
    expect(form.get("number")).toBe("639170000001");
    expect(form.get("message")).toBe("Hello & welcome");
    expect(form.get("sendername")).toBe("FAKECLINIC");
  });

  it("refuses bad input without calling Semaphore", async () => {
    const { provider, calls } = fake({ json: [] });
    expect(await provider.send({ to: "09170000001", body: "Hi" })).toEqual({
      ok: false,
      code: "bad_number",
    });
    expect(await provider.send({ to: "+639170000001", body: "  " })).toEqual({
      ok: false,
      code: "empty_body",
    });
    expect(await provider.send({ to: "+639170000001", body: "Test message" })).toEqual({
      ok: false,
      code: "starts_with_test",
    });
    expect(calls).toHaveLength(0);
  });

  it("reports failures as short codes", async () => {
    const send = (reply: Parameters<typeof fake>[0]) =>
      fake(reply).provider.send({ to: "+639170000001", body: "Hello" });
    expect(await send({ throws: true })).toEqual({ ok: false, code: "network_error" });
    expect(await send({ ok: false, status: 500 })).toEqual({
      ok: false,
      code: "http_500",
    });
    expect(await send({ json: "invalid" })).toEqual({ ok: false, code: "bad_response" });
    expect(await send({ json: { error: "x" } })).toEqual({
      ok: false,
      code: "bad_response",
    });
    expect(await send({ json: [{ message_id: 1, status: "Failed" }] })).toEqual({
      ok: false,
      code: "provider_failed",
    });
    expect(await send({ json: [{ message_id: "a1", status: "Sent" }] })).toEqual({
      ok: true,
      id: "a1",
      status: "sent",
    });
  });
});

describe("reminder timing (Manila)", () => {
  it("sends only from 8:00 am to 6:59 pm Manila time", () => {
    expect(isWithinSendWindow(new Date("2026-12-03T23:59:00Z"))).toBe(false); // 7:59 am
    expect(isWithinSendWindow(new Date("2026-12-04T00:00:00Z"))).toBe(true); // 8:00 am
    expect(isWithinSendWindow(new Date("2026-12-04T10:59:00Z"))).toBe(true); // 6:59 pm
    expect(isWithinSendWindow(new Date("2026-12-04T11:00:00Z"))).toBe(false); // 7:00 pm
    expect(isWithinSendWindow(new Date("2026-12-04T18:00:00Z"))).toBe(false); // 2:00 am
  });

  it("uses the Manila calendar date", () => {
    expect(manilaDate(new Date("2026-12-03T15:59:59Z"))).toBe("2026-12-03");
    expect(manilaDate(new Date("2026-12-03T16:00:00Z"))).toBe("2026-12-04");
    expect(addDaysIso("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDaysIso("2028-03-01", -1)).toBe("2028-02-29");
  });

  it("writes dates and times the way a parent reads them", () => {
    expect(manilaDateAndTime(new Date("2026-12-04T01:30:00Z"))).toEqual({
      date: "Dec 4",
      time: "9:30 AM",
    });
    expect(manilaDateAndTime(new Date("2026-12-04T04:05:00Z")).time).toBe("12:05 PM");
    expect(manilaDateAndTime(new Date("2026-12-04T16:00:00Z"))).toEqual({
      date: "Dec 5",
      time: "12:00 AM",
    });
  });
});

describe("reminder wording", () => {
  it("fills placeholders and tidies spaces", () => {
    expect(
      renderTemplate("Hi!  {child_name} at {clinic_name}\n{unknown} {clinic_phone}", {
        child_name: "Alpha",
        clinic_name: "Fake Clinic",
      }),
    ).toBe("Hi! Alpha at Fake Clinic");
  });

  it("cuts very long wording", () => {
    expect(renderTemplate("x".repeat(500), {})).toHaveLength(MAX_SMS_LENGTH);
  });

  it("has safe built-in wording", () => {
    for (const template of Object.values(DEFAULT_REMINDER_TEMPLATES)) {
      expect(template.length).toBeLessThanOrEqual(160);
      expect(template).not.toMatch(/^test/i);
      for (const [, name] of template.matchAll(/\{([a-z_]+)\}/g)) {
        expect(REMINDER_PLACEHOLDERS as readonly string[]).toContain(name);
      }
    }
  });
});

const recipient = {
  clinic_id: "clinic-1",
  clinic_name: "Fake Clinic",
  clinic_phone: "0917 000 0000",
  patient_id: "patient-1",
  patient_first_name: "Alpha",
  guardian_id: "guardian-1",
  guardian_mobile: "+639170000001",
};

describe("appointment reminders", () => {
  const row: AppointmentCandidate = {
    ...recipient,
    template_text: DEFAULT_REMINDER_TEMPLATES.appointment,
    appointment_id: "appt-1",
    starts_at: "2026-12-04T01:30:00Z",
  };

  it("plans one message per appointment and guardian", () => {
    const planned = planAppointmentMessages([
      row,
      row,
      { ...row, guardian_id: "guardian-2", guardian_mobile: "+639170000002" },
    ]);
    expect(planned).toHaveLength(2);
    expect(planned[0]).toEqual({
      clinicId: "clinic-1",
      guardianId: "guardian-1",
      patientId: "patient-1",
      kind: "appointment",
      to: "+639170000001",
      body: "Reminder from Fake Clinic: Alpha has an appointment on Dec 4 at 9:30 AM. To change it, please call 0917 000 0000.",
      dedupeKey: "appointment:appt-1:guardian-1",
    });
  });

  it("drops rows without a usable mobile number or time", () => {
    expect(planAppointmentMessages([{ ...row, guardian_mobile: null }])).toEqual([]);
    expect(planAppointmentMessages([{ ...row, guardian_mobile: "12345" }])).toEqual([]);
    expect(planAppointmentMessages([{ ...row, starts_at: "not a date" }])).toEqual([]);
    expect(planAppointmentMessages([{ ...row, template_text: "{unknown}" }])).toEqual([]);
  });
});

describe("vaccine reminders", () => {
  // SYNTHETIC schedule for arithmetic only. Not a real vaccine schedule.
  const schedule: Schedule = {
    id: "test-schedule",
    version: "TEST",
    source: "Synthetic fixture",
    overdueGraceDays: 10,
    vaccines: [
      {
        code: "TESTVAX",
        name: "Test vaccine",
        doses: [
          {
            label: "Dose 1",
            minAgeDays: 30,
            recommendedAgeDays: 40,
            maxAgeDays: null,
            minIntervalFromPreviousDays: null,
          },
        ],
      },
    ],
  };
  const row = (kind: VaccineCandidate["kind"], dob: string): VaccineCandidate => ({
    ...recipient,
    kind,
    days_offset: 7,
    template_text: DEFAULT_REMINDER_TEMPLATES[kind],
    patient_dob: dob,
    doses: [],
  });
  const today = "2026-12-03";

  it("sends nothing without a signed-off schedule", () => {
    expect(
      planVaccineMessages([row("vaccine_due", "2026-10-28")], [], today, forecast),
    ).toEqual([]);
  });

  it("reminds once when a dose is recommended within the coming days", () => {
    // Born 2026-10-28: recommended at 40 days = 2026-12-07, four days away.
    const planned = planVaccineMessages(
      [row("vaccine_due", "2026-10-28"), row("vaccine_due", "2026-10-28")],
      [schedule],
      today,
      forecast,
    );
    expect(planned).toHaveLength(1);
    expect(planned[0]!.dedupeKey).toBe("vaccine_due:patient-1:guardian-1:2026-12-07");
    expect(planned[0]!.body).toBe(
      "Reminder from Fake Clinic: Alpha is due for a vaccine visit soon. Please call 0917 000 0000 to book.",
    );
    expect(planned[0]!.body).not.toContain("Test vaccine");
  });

  it("stays quiet when the dose is far away, already given or not yet overdue", () => {
    // Recommended 2026-12-21: more than 7 days away.
    expect(
      planVaccineMessages(
        [row("vaccine_due", "2026-11-11")],
        [schedule],
        today,
        forecast,
      ),
    ).toEqual([]);
    const given = {
      ...row("vaccine_due", "2026-10-28"),
      doses: [
        { id: "d1", vaccineCode: "TESTVAX", givenOn: "2026-11-30", verified: true },
      ],
    };
    expect(planVaccineMessages([given], [schedule], today, forecast)).toEqual([]);
    expect(
      planVaccineMessages(
        [row("vaccine_overdue", "2026-10-28")],
        [schedule],
        today,
        forecast,
      ),
    ).toEqual([]);
  });

  it("reminds once when a dose is overdue", () => {
    // Born 2026-09-01: recommended 2026-10-11, overdue after the 10-day grace.
    const planned = planVaccineMessages(
      [row("vaccine_overdue", "2026-09-01")],
      [schedule],
      today,
      forecast,
    );
    expect(planned).toHaveLength(1);
    expect(planned[0]!.kind).toBe("vaccine_overdue");
    expect(planned[0]!.dedupeKey).toBe("vaccine_overdue:patient-1:guardian-1:2026-10-11");
  });
});

describe("the service-role key stays out of the app", () => {
  it("is named only in the reminder job", async () => {
    const job = await readFile(
      path.join(process.cwd(), "supabase/functions/send-reminders/index.ts"),
      "utf8",
    );
    expect(job).toContain("SUPABASE_SERVICE_ROLE_KEY");
    expect(job).toContain("isWithinSendWindow");
    expect(job).not.toMatch(/console\./);
    const example = await readFile(path.join(process.cwd(), ".env.example"), "utf8");
    expect(example).not.toMatch(/^[A-Z_]*SERVICE_ROLE[A-Z_]*=/m);
  });
});
