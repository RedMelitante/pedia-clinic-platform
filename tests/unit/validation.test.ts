import { describe, expect, it } from "vitest";

import { can, requiresMfa } from "@/lib/roles";
import { signUpSchema, totpCodeSchema } from "@/lib/validation/auth";
import { createClinicSchema, inviteSchema } from "@/lib/validation/clinic";
import { fieldErrors, safeNextPath } from "@/lib/validation/common";

describe("safeNextPath", () => {
  it("keeps in-app paths", () => {
    expect(safeNextPath("/invite/abc")).toBe("/invite/abc");
  });

  it("rejects anything that could leave the app", () => {
    for (const value of [
      "https://evil.example",
      "//evil.example",
      "/\\evil",
      "",
      null,
      5,
    ]) {
      expect(safeNextPath(value)).toBe("/clinics");
    }
  });
});

describe("auth schemas", () => {
  it("normalises email and enforces password length", () => {
    const ok = signUpSchema.safeParse({
      email: " Person@Example.TEST ",
      password: "0123456789",
    });
    expect(ok.success && ok.data.email).toBe("person@example.test");

    const short = signUpSchema.safeParse({
      email: "person@example.test",
      password: "123456789",
    });
    expect(short.success).toBe(false);
    if (!short.success) {
      expect(fieldErrors(short.error)).toEqual({ password: "errors.passwordTooShort" });
    }
  });

  it("accepts a 6-digit code with spaces and rejects anything else", () => {
    const factorId = "3f2a9c1e-5b7d-4e8a-9c21-7d4e5f6a8b90";
    const ok = totpCodeSchema.safeParse({ factorId, code: "123 456" });
    expect(ok.success && ok.data.code).toBe("123456");
    expect(totpCodeSchema.safeParse({ factorId, code: "12345" }).success).toBe(false);
    expect(totpCodeSchema.safeParse({ factorId, code: "abcdef" }).success).toBe(false);
  });
});

describe("clinic schemas", () => {
  it("trims names and turns empty optional fields into undefined", () => {
    const parsed = createClinicSchema.safeParse({
      name: "  Test Clinic ",
      displayName: "Owner",
      isDoctor: true,
      address: "   ",
      phone: "",
    });
    expect(parsed.success && parsed.data).toEqual({
      name: "Test Clinic",
      displayName: "Owner",
      isDoctor: true,
      address: undefined,
      phone: undefined,
    });
  });

  it("requires at least one valid role on an invite", () => {
    const clinicId = "3f2a9c1e-5b7d-4e8a-9c21-7d4e5f6a8b90";
    const none = inviteSchema.safeParse({ clinicId, email: "a@example.test", roles: [] });
    expect(none.success).toBe(false);
    if (!none.success)
      expect(fieldErrors(none.error)).toEqual({ roles: "errors.roleRequired" });

    expect(
      inviteSchema.safeParse({ clinicId, email: "a@example.test", roles: ["admin"] })
        .success,
    ).toBe(false);

    const dupes = inviteSchema.safeParse({
      clinicId,
      email: "a@example.test",
      roles: ["doctor", "doctor"],
    });
    expect(dupes.success && dupes.data.roles).toEqual(["doctor"]);
  });
});

describe("role rules (docs/DECISIONS.md D1)", () => {
  it("requires two-step sign-in for owners and doctors only", () => {
    expect(requiresMfa(["owner"])).toBe(true);
    expect(requiresMfa(["doctor"])).toBe(true);
    expect(requiresMfa(["secretary"])).toBe(false);
  });

  it("gives a non-doctor owner no clinical write access", () => {
    expect(can.manageClinic(["owner"])).toBe(true);
    expect(can.recordVitals(["owner"])).toBe(false);
    expect(can.recordClinicDose(["owner"])).toBe(false);
    expect(can.encodeHistoricalDose(["owner"])).toBe(false);
    expect(can.writeClinicalNotes(["owner"])).toBe(false);
  });

  it("lets a secretary record vitals and encode historical doses only", () => {
    expect(can.recordVitals(["secretary"])).toBe(true);
    expect(can.encodeHistoricalDose(["secretary"])).toBe(true);
    expect(can.recordClinicDose(["secretary"])).toBe(false);
    expect(can.writeClinicalNotes(["secretary"])).toBe(false);
    expect(can.manageClinic(["secretary"])).toBe(false);
  });

  it("lets an owner who is also a doctor do both", () => {
    expect(can.manageClinic(["owner", "doctor"])).toBe(true);
    expect(can.writeClinicalNotes(["owner", "doctor"])).toBe(true);
  });
});
