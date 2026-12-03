import { expect, test } from "@playwright/test";

import { en } from "../../lib/i18n/en";

const MIN_TOUCH_TARGET = 44;

test.describe("base layout", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
  });

  test("renders the home page", async ({ page }) => {
    await expect(
      page.getByRole("heading", { level: 1, name: en.home.title }),
    ).toBeVisible();
    await expect(page).toHaveTitle(en.app.name);
  });

  test("never scrolls sideways", async ({ page }) => {
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("navigation is reachable on this screen size", async ({ page }) => {
    const width = page.viewportSize()?.width ?? 0;
    const nav = page.getByRole("navigation", { name: en.nav.label });

    if (width >= 1024) {
      // Landscape tablets and desktops: the side rail is always visible.
      await expect(nav).toBeVisible();
    } else {
      // Portrait tablets and phones: the menu opens from the top bar.
      await expect(nav).toBeHidden();
      await page.getByRole("button", { name: en.nav.openMenu }).click();
      await expect(nav).toBeVisible();
    }
    await expect(nav.getByRole("link", { name: en.nav.today })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  test("interactive controls are at least 44px tall and wide", async ({ page }) => {
    const width = page.viewportSize()?.width ?? 0;
    if (width < 1024) {
      await page.getByRole("button", { name: en.nav.openMenu }).click();
      await expect(page.getByRole("navigation", { name: en.nav.label })).toBeVisible();
    }

    const controls = page.locator("a:visible, button:visible");
    const count = await controls.count();
    expect(count).toBeGreaterThan(0);

    for (let i = 0; i < count; i++) {
      const control = controls.nth(i);
      const box = await control.boundingBox();
      const label =
        (await control.getAttribute("aria-label")) ?? (await control.innerText());
      expect(box, `no layout box for "${label}"`).not.toBeNull();
      expect(box!.height, `"${label}" is too short`).toBeGreaterThanOrEqual(
        MIN_TOUCH_TARGET,
      );
      expect(box!.width, `"${label}" is too narrow`).toBeGreaterThanOrEqual(
        MIN_TOUCH_TARGET,
      );
    }
  });
});
