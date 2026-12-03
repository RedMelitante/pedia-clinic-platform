import { createHmac } from "node:crypto";

import { expect, type Page, type TestInfo } from "@playwright/test";

import { en } from "../../lib/i18n/en";

export const MIN_TOUCH_TARGET = 44;
export const PASSWORD = "correct-horse-battery-staple";

/** A unique fake email per test and device project. All test people are fake. */
export function fakeEmail(testInfo: TestInfo, label: string): string {
  const unique = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  return `${label}.${testInfo.project.name}.${unique}@example.test`;
}

function base32Decode(input: string): Buffer {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const char of input.replace(/=+$/, "").toUpperCase()) {
    const value = alphabet.indexOf(char);
    if (value < 0) throw new Error("Invalid base32 secret");
    bits += value.toString(2).padStart(5, "0");
  }
  const bytes = bits.match(/.{8}/g) ?? [];
  return Buffer.from(bytes.map((byte) => parseInt(byte, 2)));
}

/** RFC 6238 time-based one-time password (what an authenticator app shows). */
export function totp(secret: string, now = Date.now()): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(now / 30_000)));
  const digest = createHmac("sha1", base32Decode(secret)).update(counter).digest();
  const offset = digest[digest.length - 1]! & 0x0f;
  const code = (digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return code.toString().padStart(6, "0");
}

export async function signUp(page: Page, email: string, next?: string) {
  await page.goto(next ? `/sign-up?next=${encodeURIComponent(next)}` : "/sign-up");
  await page.getByLabel(en.auth.email).fill(email);
  await page.getByLabel(en.auth.password).fill(PASSWORD);
  await page.getByRole("button", { name: en.auth.signUp }).click();
}

export async function signOut(page: Page) {
  await page.getByRole("button", { name: en.nav.account }).first().click();
  await page.getByRole("menuitem", { name: en.nav.signOut }).click();
  await expect(page).toHaveURL(/\/sign-in/);
}

/** Complete authenticator-app setup on the two-step sign-in page. */
export async function setUpTwoStep(page: Page) {
  await expect(page.getByRole("heading", { name: en.mfa.setupTitle })).toBeVisible();
  await page.getByRole("button", { name: en.mfa.start }).click();
  const secret = (await page.getByTestId("totp-secret").innerText()).trim();
  // Avoid typing a code in the last seconds of its 30-second window.
  const msLeft = 30_000 - (Date.now() % 30_000);
  if (msLeft < 4_000) await page.waitForTimeout(msLeft + 250);
  await page.getByLabel(en.mfa.code).fill(totp(secret));
  await page.getByRole("button", { name: en.mfa.verify }).click();
  return secret;
}

export async function expectNoSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

/** Every visible button, link, input and select must be at least 44px in both directions. */
export async function expectTouchTargets(page: Page) {
  const controls = page.locator(
    "a:visible, button:visible, select:visible, input:visible:not([type=hidden]):not([type=checkbox])",
  );
  const count = await controls.count();
  expect(count).toBeGreaterThan(0);
  for (let i = 0; i < count; i++) {
    const control = controls.nth(i);
    const box = await control.boundingBox();
    const label =
      (await control.getAttribute("aria-label")) ??
      (await control.getAttribute("name")) ??
      (await control.innerText());
    expect(box, `no layout box for "${label}"`).not.toBeNull();
    expect(box!.height, `"${label}" is too short`).toBeGreaterThanOrEqual(
      MIN_TOUCH_TARGET,
    );
    expect(box!.width, `"${label}" is too narrow`).toBeGreaterThanOrEqual(
      MIN_TOUCH_TARGET,
    );
  }
  // Checkboxes are small boxes inside a 44px-tall label row.
  const checkRows = page.locator("label:visible:has(input[type=checkbox])");
  for (let i = 0; i < (await checkRows.count()); i++) {
    const box = await checkRows.nth(i).boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
  }
}

export async function openNav(page: Page) {
  const width = page.viewportSize()?.width ?? 0;
  const nav = page.getByRole("navigation", { name: en.nav.label });
  if (width < 1024) {
    await page.getByRole("button", { name: en.nav.openMenu }).click();
  }
  await expect(nav).toBeVisible();
  return nav;
}

/** Error messages shown by the app (excludes the framework's route announcer). */
export function alertMessage(page: Page) {
  return page.locator('[role="alert"]:not(#__next-route-announcer__)');
}

/**
 * Sign up a fake owner-doctor, create a clinic, pass two-step sign-in.
 * Returns the clinic's base URL, e.g. http://127.0.0.1:3100/c/<id>.
 */
export async function setUpClinic(
  page: Page,
  testInfo: TestInfo,
  displayName = "Dr. Test Owner",
) {
  await signUp(page, fakeEmail(testInfo, "owner"));
  await expect(page).toHaveURL(/\/clinics$/);
  await page.getByLabel(en.clinics.name).fill(`Test Clinic ${testInfo.project.name}`);
  await page.getByLabel(en.clinics.yourName).fill(displayName);
  await page.getByLabel(en.clinics.isDoctor).check();
  await page.getByRole("button", { name: en.clinics.create }).click();
  await expect(page).toHaveURL(/\/account\/mfa\?next=/);
  await setUpTwoStep(page);
  await expect(page).toHaveURL(/\/c\/[0-9a-f-]{36}$/);
  return page.url();
}
