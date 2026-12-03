import { expect, test } from "@playwright/test";

import { en } from "../../lib/i18n/en";
import {
  alertMessage,
  expectNoSidewaysScroll,
  expectTouchTargets,
  fakeEmail,
  openNav,
  setUpTwoStep,
  signOut,
  signUp,
} from "./helpers";

test("owner sets up a clinic, invites a secretary, and other clinics stay locked out", async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  const ownerEmail = fakeEmail(testInfo, "owner");
  const secretaryEmail = fakeEmail(testInfo, "secretary");
  const strangerEmail = fakeEmail(testInfo, "stranger");
  const clinicName = `Test Clinic ${testInfo.project.name}`;

  // --- Owner signs up and creates a clinic as owner + doctor ----------------
  await signUp(page, ownerEmail);
  await expect(page).toHaveURL(/\/clinics$/);
  await expect(page.getByText(en.clinics.empty)).toBeVisible();
  await expectTouchTargets(page);

  await page.getByLabel(en.clinics.name).fill(clinicName);
  await page.getByLabel(en.clinics.yourName).fill("Dr. Test Owner");
  await page.getByLabel(en.clinics.isDoctor).check();
  await page.getByRole("button", { name: en.clinics.create }).click();

  // Owners and doctors must pass two-step sign-in before entering the clinic.
  await expect(page).toHaveURL(/\/account\/mfa\?next=/);
  await expectTouchTargets(page);
  await setUpTwoStep(page);

  await expect(page).toHaveURL(/\/c\/[0-9a-f-]{36}$/);
  const clinicUrl = page.url();
  await expect(
    page.getByText(en.home.welcome.replace("{name}", "Dr. Test Owner")),
  ).toBeVisible();

  // --- Base layout inside a clinic -----------------------------------------
  await expectNoSidewaysScroll(page);
  const nav = await openNav(page);
  await expect(nav.getByRole("link", { name: en.nav.today })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expectTouchTargets(page);
  await nav.getByRole("link", { name: en.nav.settings }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole("heading", { name: en.settings.title })).toBeVisible();
  await expectNoSidewaysScroll(page);
  await expectTouchTargets(page);

  // --- Owner edits the clinic and invites a secretary -----------------------
  const phone = page.getByLabel(en.clinics.phone);
  await phone.fill("0000 000 0000");
  await page
    .locator("form", { has: phone })
    .getByRole("button", { name: en.common.save })
    .click();
  await expect(
    page.getByRole("status").filter({ hasText: en.common.saved }),
  ).toBeVisible();

  await page.getByLabel(en.settings.inviteEmail).fill(secretaryEmail);
  await page.getByRole("button", { name: en.settings.inviteSend }).click();
  const inviteUrl = (await page.getByTestId("form-detail").innerText()).trim();
  expect(inviteUrl).toMatch(/\/invite\/[0-9a-f]{64}$/);
  const invitePath = new URL(inviteUrl).pathname;
  await expect(page.getByText(secretaryEmail)).toBeVisible();

  await signOut(page);

  // --- A stranger cannot use the invite or see the clinic -------------------
  await signUp(page, strangerEmail, invitePath);
  await expect(page).toHaveURL(new RegExp(`${invitePath}$`));
  await expect(alertMessage(page)).toHaveText(en.errors.inviteWrongEmail);
  await page.goto(clinicUrl);
  await expect(page.getByRole("heading", { name: en.notFound.title })).toBeVisible();
  await page.goto(`${clinicUrl}/settings`);
  await expect(page.getByRole("heading", { name: en.notFound.title })).toBeVisible();
  await page.goto("/clinics");
  await expect(page.getByText(clinicName)).toHaveCount(0);
  await signOut(page);

  // --- The secretary accepts and gets a limited view -------------------------
  await signUp(page, secretaryEmail, invitePath);
  await expect(page).toHaveURL(new RegExp(`${invitePath}$`));
  await expect(page.getByText(clinicName)).toBeVisible();
  await page.getByLabel(en.invite.yourName).fill("Test Secretary");
  await page.getByRole("button", { name: en.invite.accept }).click();

  // Secretaries are not required to use two-step sign-in.
  await expect(page).toHaveURL(clinicUrl);
  await page.goto(`${clinicUrl}/settings`);
  await expect(page.getByText(en.settings.clinicReadOnly)).toBeVisible();
  await expect(page.getByText(en.settings.ownersOnly)).toBeVisible();
  await expect(page.getByLabel(en.settings.inviteEmail)).toHaveCount(0);
  await expect(page.getByText("Dr. Test Owner")).toBeVisible();

  // The invite link cannot be used a second time.
  await page.goto(invitePath);
  await expect(alertMessage(page)).toHaveText(en.errors.inviteInvalid);
});

test("a doctor saves their profile and signature", async ({ page }, testInfo) => {
  await signUp(page, fakeEmail(testInfo, "doctor"));
  await expect(page).toHaveURL(/\/clinics$/);
  await page.goto("/account/profile");
  await expectTouchTargets(page);

  await page.getByLabel(en.profile.fullName).fill("Test Doctor, MD");
  await page.getByLabel(en.profile.prcNo).fill("0000000");
  // A 1x1 transparent PNG stands in for a signature.
  await page.getByLabel(en.profile.signature).setInputFiles({
    name: "signature.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
      "base64",
    ),
  });
  await page.getByRole("button", { name: en.common.save }).click();
  await expect(page.getByRole("status")).toContainText(en.common.saved);

  await page.reload();
  await expect(page.getByLabel(en.profile.fullName)).toHaveValue("Test Doctor, MD");
  await expect(page.getByAltText(en.profile.signatureAlt)).toBeVisible();
});
