import { expect, test } from "@playwright/test";

import { en } from "../../lib/i18n/en";
import { manilaIsoDate } from "../../lib/time";
import { expectNoSidewaysScroll, expectTouchTargets, setUpClinic } from "./helpers";

// All names, vaccines and lot numbers here are fake.
test("record a clinic dose and a baby-book dose on the vaccine record", async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  const clinicUrl = await setUpClinic(page, testInfo);
  const today = manilaIsoDate(new Date());

  await page.goto(`${clinicUrl}/patients/new`);
  await page.getByLabel(en.patients.mobile).fill("0917 000 0401");
  await page.getByLabel(en.patients.guardianName).fill("Testparent Vaccine");
  await page.getByLabel(en.patients.relationship).fill(en.relationships.mother);
  await page.getByLabel(en.patients.firstName).fill("Foxtrot");
  await page.getByLabel(en.patients.lastName).fill("Vaccine");
  await page.getByLabel(en.patients.sex).selectOption({ label: en.sex.male });
  await page.getByLabel(en.patients.dob).fill("2025-01-10");
  await page.getByRole("button", { name: en.patients.save }).click();
  await expect(page).toHaveURL(/\/patients\/[0-9a-f-]{36}$/);

  const summary = page.getByTestId("immunization-summary");
  await expect(summary).toContainText("0 dose(s) recorded");
  await expect(summary).toContainText(en.immunizations.noSchedules);
  await summary.getByRole("link", { name: en.immunizations.link }).click();
  await expect(page.getByRole("heading", { name: en.immunizations.title })).toBeVisible();
  await expect(page.getByTestId("no-schedules")).toBeVisible();
  await expect(page.getByText(en.immunizations.none)).toBeVisible();
  await expectTouchTargets(page);
  await expectNoSidewaysScroll(page);

  // --- Dose given in the clinic today -------------------------------------------
  await page.getByLabel(en.immunizations.vaccineName).fill("Sample vaccine one");
  await page.getByLabel(en.immunizations.doseLabel).fill("Dose 1");
  await page.getByLabel(en.immunizations.lotNo).fill("LOT-TEST-7");
  await page.getByRole("button", { name: en.immunizations.save }).click();
  await expect(page.getByText(en.immunizations.saved)).toBeVisible();
  const table = page.getByTestId("dose-table");
  const first = table.getByRole("row").filter({ hasText: "Sample vaccine one" });
  await expect(first).toContainText("Lot LOT-TEST-7");
  await expect(first).toContainText(en.immunizations.sources.clinic_stock);
  await expect(first).toContainText(en.immunizations.verified);

  // --- Rules on dates and sources ---------------------------------------------------
  await page.getByLabel(en.immunizations.vaccineName).fill("Sample vaccine two");
  await page.getByLabel(en.immunizations.givenOn).fill("2025-03-10");
  await page.getByRole("button", { name: en.immunizations.save }).click();
  await expect(page.getByText(en.errors.clinicDoseToday)).toBeVisible();

  await page.getByLabel(en.immunizations.historical).check();
  await page.getByRole("button", { name: en.immunizations.save }).click();
  await expect(page.getByText(en.errors.historicalSource)).toBeVisible();

  await page.getByLabel(en.immunizations.givenOn).fill("2024-12-01");
  await page
    .getByLabel(en.immunizations.source)
    .selectOption({ label: en.immunizations.sources.given_elsewhere });
  await page.getByRole("button", { name: en.immunizations.save }).click();
  await expect(page.getByText(en.errors.doseBeforeBirth)).toBeVisible();

  // --- Past dose from the baby book ---------------------------------------------------
  await page.getByLabel(en.immunizations.givenOn).fill("2025-03-10");
  await page.getByRole("button", { name: en.immunizations.save }).click();
  const second = table.getByRole("row").filter({ hasText: "Sample vaccine two" });
  await expect(second).toContainText("Mar 10, 2025");
  await expect(second).toContainText(en.immunizations.historicalMark);
  await expect(second).toContainText(en.immunizations.sources.given_elsewhere);
  // Oldest first.
  await expect(table.getByRole("row").nth(1)).toContainText("Sample vaccine two");
  await expect(page.getByRole("button", { name: en.common.print })).toBeVisible();
  await expectTouchTargets(page);
  await expectNoSidewaysScroll(page);

  // --- Remove a wrong entry ---------------------------------------------------------
  await second.getByRole("button", { name: en.immunizations.remove }).click();
  await expect(table.getByRole("row")).toHaveCount(2);

  await page.getByRole("link", { name: en.visits.backToPatient }).click();
  await expect(page.getByTestId("immunization-summary")).toContainText(
    "1 dose(s) recorded",
  );
  expect(today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
});
