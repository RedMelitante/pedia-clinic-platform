import { afterEach, describe, expect, it, vi } from "vitest";

import { log, sanitizeContext } from "@/lib/log";

afterEach(() => vi.restoreAllMocks());

describe("sanitizeContext", () => {
  it("keeps IDs, machine codes, numbers and booleans", () => {
    const context = {
      patientId: "3f2a9c1e-5b7d-4e8a-9c21-7d4e5f6a8b90",
      action: "visit.lock",
      count: 3,
      ok: true,
    };
    expect(sanitizeContext(context)).toEqual(context);
  });

  it("redacts free text such as names, dates of birth and notes", () => {
    expect(
      sanitizeContext({
        name: "Juan dela Cruz",
        note: "fever for 3 days",
        mobile: "+63 917 000 0000",
      }),
    ).toEqual({ name: "[redacted]", note: "[redacted]", mobile: "[redacted]" });
  });
});

describe("log.error", () => {
  it("logs the error name but never the error message", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    log.error("patient.save_failed", new TypeError("Juan dela Cruz has no birthday"), {
      patientId: "3f2a9c1e-5b7d-4e8a-9c21-7d4e5f6a8b90",
    });
    const line = String(spy.mock.calls[0]?.[0]);
    expect(line).toContain('"errorName":"TypeError"');
    expect(line).toContain("3f2a9c1e-5b7d-4e8a-9c21-7d4e5f6a8b90");
    expect(line).not.toContain("Juan");
  });
});
