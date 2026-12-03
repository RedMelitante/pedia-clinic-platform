import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
const baseURL = `http://127.0.0.1:${PORT}`;

// Tablet first (CLAUDE.md rule 9). All projects run on Chromium with each
// device's viewport and touch settings, so one browser download covers CI.
const chromium = { browserName: "chromium" as const };

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    trace: "off",
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH }
      : undefined,
  },
  projects: [
    {
      name: "ipad-portrait",
      use: { ...devices["iPad (gen 7)"], ...chromium },
    },
    {
      name: "ipad-landscape",
      use: { ...devices["iPad (gen 7) landscape"], ...chromium },
    },
    {
      name: "android-tablet",
      use: { ...devices["Galaxy Tab S4"], ...chromium },
    },
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "android-phone",
      use: { ...devices["Pixel 7"] },
    },
  ],
  webServer: {
    command: `pnpm build && pnpm start --port ${PORT}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
