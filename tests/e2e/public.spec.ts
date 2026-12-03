import { expect, test } from "@playwright/test";

import { en } from "../../lib/i18n/en";
import { alertMessage, expectNoSidewaysScroll, expectTouchTargets } from "./helpers";

test.describe("signed-out visitors", () => {
  test("are sent to sign-in and keep where they were going", async ({ page }) => {
    await page.goto("/clinics");
    await expect(page).toHaveURL(/\/sign-in\?next=%2Fclinics$/);
    await expect(page.getByRole("heading", { name: en.auth.signInTitle })).toBeVisible();
  });

  test("cannot open a clinic page", async ({ page }) => {
    await page.goto("/c/3f2a9c1e-5b7d-4e8a-9c21-7d4e5f6a8b90");
    await expect(page).toHaveURL(/\/sign-in/);
  });

  test("sign-in and sign-up pages fit the screen with 44px controls", async ({
    page,
  }) => {
    for (const path of ["/sign-in", "/sign-up"]) {
      await page.goto(path);
      await expectNoSidewaysScroll(page);
      await expectTouchTargets(page);
    }
  });

  test("see a clear error for a wrong password", async ({ page }) => {
    await page.goto("/sign-in");
    await page.getByLabel(en.auth.email).fill("nobody@example.test");
    await page.getByLabel(en.auth.password).fill("wrong-password-here");
    await page.getByRole("button", { name: en.auth.signIn }).click();
    await expect(alertMessage(page)).toHaveText(en.errors.signInFailed);
  });

  test("are told when a new password is too short", async ({ page }) => {
    await page.goto("/sign-up");
    await page.getByLabel(en.auth.email).fill("short@example.test");
    await page.getByLabel(en.auth.password).fill("short");
    await page.getByRole("button", { name: en.auth.signUp }).click();
    await expect(page.getByText(en.errors.passwordTooShort)).toBeVisible();
  });
});
