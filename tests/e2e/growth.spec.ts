import { expect, test } from "@playwright/test";

import { en } from "../../lib/i18n/en";
import { expectNoSidewaysScroll, expectTouchTargets, setUpClinic } from "./helpers";

// All names and numbers here are fake.
test("growth charts plot vitals and say plainly that reference tables are missing", async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  const clinicUrl = await setUpClinic(page, testInfo);

  await page.goto(`${clinicUrl}/patients/new`);
  await page.getByLabel(en.patients.mobile).fill("0917 000 0301");
  await page.getByLabel(en.patients.guardianName).fill("Testparent Growth");
  await page.getByLabel(en.patients.relationship).fill(en.relationships.father);
  await page.getByLabel(en.patients.firstName).fill("Echo");
  await page.getByLabel(en.patients.lastName).fill("Growth");
  await page.getByLabel(en.patients.sex).selectOption({ label: en.sex.female });
  await page.getByLabel(en.patients.dob).fill("2025-03-03");
  await page.getByRole("button", { name: en.patients.save }).click();
  await expect(page).toHaveURL(/\/patients\/[0-9a-f-]{36}$/);
  const patientUrl = page.url();

  await page.getByRole("link", { name: en.growth.link }).click();
  await expect(page.getByText(en.growth.noPoints)).toBeVisible();
  await expect(page.getByTestId("growth-no-reference")).toBeVisible();

  await page.goto(`${patientUrl}/vitals/new`);
  await page.getByLabel(en.vitals.weight).fill("10.25");
  await page.getByLabel(en.vitals.length).fill("80.5");
  await page.getByLabel(en.vitals.headCirc).fill("46");
  await page.getByRole("button", { name: en.vitals.save }).click();
  await expect(page).toHaveURL(patientUrl);

  await page.getByRole("link", { name: en.growth.link }).click();
  await expect(page.getByTestId("growth-chart")).toBeVisible();
  await expect(page.getByTestId("growth-no-reference")).toBeVisible();
  const table = page.getByTestId("growth-table");
  await expect(table.getByRole("row")).toHaveCount(2);
  await expect(table).toContainText("10.25");
  await expect(table).toContainText(en.growth.notAvailable);
  await expect(page.getByRole("button", { name: en.common.print })).toBeVisible();
  await expectTouchTargets(page);
  await expectNoSidewaysScroll(page);

  await page.getByRole("link", { name: en.growth.charts.stature }).click();
  await expect(page.getByTestId("growth-table")).toContainText("80.50");
  await page.getByRole("link", { name: en.growth.charts.weight_stature }).click();
  await expect(page.getByText(en.growth.xLength)).toBeVisible();
  await page.getByRole("link", { name: en.growth.charts.bmi }).click();
  await expect(page.getByTestId("growth-table")).toContainText("15.8");
  await page.getByRole("link", { name: en.growth.charts.head }).click();
  await expect(page.getByTestId("growth-table")).toContainText("46.00");
  await expectNoSidewaysScroll(page);
});
