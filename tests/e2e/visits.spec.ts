import { expect, test } from "@playwright/test";

import { en } from "../../lib/i18n/en";
import { expectNoSidewaysScroll, expectTouchTargets, setUpClinic } from "./helpers";

// All names, numbers and note text here are fake.
test("vitals, visit note, diagnosis, lock, addendum and previous visits", async ({
  page,
}, testInfo) => {
  test.setTimeout(180_000);
  const clinicUrl = await setUpClinic(page, testInfo);

  await page.goto(`${clinicUrl}/patients/new`);
  await page.getByLabel(en.patients.mobile).fill("0917 000 0201");
  await page.getByLabel(en.patients.guardianName).fill("Testparent Visit");
  await page.getByLabel(en.patients.relationship).fill(en.relationships.mother);
  await page.getByLabel(en.patients.firstName).fill("Delta");
  await page.getByLabel(en.patients.lastName).fill("Visit");
  await page.getByLabel(en.patients.sex).selectOption({ label: en.sex.male });
  await page.getByLabel(en.patients.dob).fill("2025-06-06");
  await page.getByRole("button", { name: en.patients.save }).click();
  await expect(page).toHaveURL(/\/patients\/[0-9a-f-]{36}$/);
  const patientUrl = page.url();
  await expect(page.getByText(en.visits.none)).toBeVisible();
  await expect(page.getByText(en.vitals.none)).toBeVisible();
  await expectTouchTargets(page);

  // --- Vitals at the front desk, before the visit ------------------------------
  await page.getByRole("link", { name: en.vitals.record }).click();
  await expect(page.getByRole("heading", { name: en.vitals.recordTitle })).toBeVisible();
  await expectTouchTargets(page);
  await expectNoSidewaysScroll(page);
  await page.getByRole("button", { name: en.vitals.save }).click();
  await expect(page.getByText(en.errors.vitalsEmpty)).toBeVisible();
  await page.getByLabel(en.vitals.weight).fill("9800");
  await page.getByRole("button", { name: en.vitals.save }).click();
  await expect(page.getByText(en.errors.outOfRange)).toBeVisible();
  await page.getByLabel(en.vitals.weight).fill("9.8");
  await page.getByLabel(en.vitals.temp).fill("36.8");
  await page.getByRole("button", { name: en.vitals.save }).click();
  await expect(page).toHaveURL(patientUrl);
  await expect(page.getByTestId("vitals-list")).toContainText(
    "Weight 9.8 kg · Temp 36.8 °C",
  );

  // --- Clinic's own headings for well-child notes --------------------------------
  await page.goto(`${clinicUrl}/settings`);
  await page.getByRole("link", { name: en.templates.link }).click();
  await expect(page.getByRole("heading", { name: en.templates.title })).toBeVisible();
  await expectTouchTargets(page);
  const wellChild = page.getByLabel(
    `${en.templates.headings}: ${en.visitTypes.well_child}`,
  );
  await wellChild.fill("Sample heading A\nSample heading B");
  await page
    .locator("form")
    .filter({ has: wellChild })
    .getByRole("button", { name: en.common.save })
    .click();
  await expect(page.getByText(en.common.saved)).toBeVisible();

  // --- Sick visit: note, diagnosis, lock ------------------------------------------
  await page.goto(patientUrl);
  await page.getByRole("button", { name: en.visits.start }).click();
  await expect(page).toHaveURL(/\/visits\/[0-9a-f-]{36}$/);
  const visitUrl = page.url();
  await expect(page.getByTestId("visit-status")).toHaveText(en.visits.open);
  await expect(page.getByTestId("vitals-list")).toContainText("Weight 9.8 kg");
  await expect(page.getByText(en.visits.noPrevious)).toBeVisible();
  await expect(page.getByTestId("icd-notice")).toBeVisible();
  await expectTouchTargets(page);
  await expectNoSidewaysScroll(page);

  await page.getByLabel("Chief complaint").fill("Sample complaint text");
  await page.getByLabel("Plan").fill("Sample plan text\nSecond line");
  await page.getByRole("button", { name: en.visits.save }).click();
  await expect(page.getByText(en.common.saved)).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Chief complaint")).toHaveValue("Sample complaint text");

  await page
    .getByLabel(en.visits.diagnosisText, { exact: true })
    .fill("Sample diagnosis text");
  await page.getByLabel(en.visits.markPrimary).check();
  await page.getByRole("button", { name: en.visits.addDiagnosis }).click();
  await expect(page.getByTestId("diagnoses")).toContainText("Sample diagnosis text");
  await expect(page.getByTestId("diagnoses")).toContainText(en.visits.primary);

  await page.getByLabel(en.visits.lockLabel).check();
  await page.getByRole("button", { name: en.visits.save }).click();
  await expect(page.getByTestId("visit-status")).toHaveText(en.visits.locked);
  await expect(page.getByTestId("visit-note")).toContainText("Sample complaint text");
  await expect(page.getByLabel("Chief complaint")).toHaveCount(0);
  await expect(page.getByRole("button", { name: en.visits.addDiagnosis })).toHaveCount(0);
  await expect(page.getByRole("button", { name: en.vitals.save })).toHaveCount(0);

  // --- Addendum on the locked visit ------------------------------------------------
  await page.getByLabel(en.visits.addendum).fill("Sample addendum text");
  await page.getByRole("button", { name: en.visits.addAddendum }).click();
  await expect(page.getByTestId("addenda")).toContainText("Sample addendum text");
  await expect(page.getByTestId("addenda")).toContainText("Dr. Test Owner");
  await expectTouchTargets(page);
  await expectNoSidewaysScroll(page);

  // --- Second visit uses the clinic's headings and lists the first one -------------
  await page.goto(patientUrl);
  await expect(page.getByTestId("visit-list")).toContainText(en.visits.locked);
  await page
    .getByLabel(en.appointments.visitType)
    .selectOption({ label: en.visitTypes.well_child });
  await page.getByRole("button", { name: en.visits.start }).click();
  await expect(page).toHaveURL(/\/visits\/[0-9a-f-]{36}$/);
  expect(page.url()).not.toBe(visitUrl);
  await expect(page.getByLabel("Sample heading A")).toBeVisible();
  await expect(page.getByLabel("Sample heading B")).toBeVisible();
  const previous = page.getByRole("complementary", { name: en.visits.previous });
  await expect(previous.getByRole("link")).toHaveCount(1);
  await expect(previous).toContainText("Sample diagnosis text");
  await previous.getByRole("link").click();
  await expect(page).toHaveURL(visitUrl);
});
