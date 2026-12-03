import { expect, test, type Page } from "@playwright/test";

import { en } from "../../lib/i18n/en";
import { expectNoSidewaysScroll, expectTouchTargets, setUpClinic } from "./helpers";

// All people, medicines, licence numbers and files here are fake.
async function registerPatient(page: Page, clinicUrl: string, mobile: string) {
  await page.goto(`${clinicUrl}/patients/new`);
  await page.getByLabel(en.patients.mobile).fill(mobile);
  await page.getByLabel(en.patients.guardianName).fill("Testparent Paper");
  await page.getByLabel(en.patients.relationship).fill(en.relationships.mother);
  await page.getByLabel(en.patients.firstName).fill("Golf");
  await page.getByLabel(en.patients.lastName).fill("Paper");
  await page.getByLabel(en.patients.sex).selectOption({ label: en.sex.female });
  await page.getByLabel(en.patients.dob).fill("2023-06-15");
  await page.getByRole("button", { name: en.patients.save }).click();
  await expect(page).toHaveURL(/\/patients\/[0-9a-f-]{36}$/);
  return page.url();
}

async function setLicence(page: Page) {
  await page.goto("/account/profile");
  await page.getByLabel(en.profile.fullName).fill("Dr. Test Owner");
  await page.getByLabel(en.profile.prcNo).fill("0000000");
  await page.getByRole("button", { name: en.common.save }).click();
  await expect(page.getByText(en.common.saved)).toBeVisible();
}

test("write, finalise and reuse a prescription", async ({ page }, testInfo) => {
  test.setTimeout(150_000);
  const clinicUrl = await setUpClinic(page, testInfo);
  const patientUrl = await registerPatient(page, clinicUrl, "0917 000 0501");

  const card = page.getByTestId("prescription-card");
  await expect(card).toContainText(en.prescriptions.none);
  await card.getByRole("button", { name: en.prescriptions.new }).click();
  await expect(page).toHaveURL(/\/prescriptions\/[0-9a-f-]{36}$/);
  const rxUrl = page.url();
  await expect(page.getByTestId("rx-status")).toHaveText(en.prescriptions.status.draft);
  await expect(page.getByText(en.prescriptions.draftNotice)).toBeVisible();
  await expect(page.getByTestId("dose-helper")).toContainText(
    en.prescriptions.doseHelperOff,
  );
  await expect(page.getByRole("button", { name: en.common.print })).toHaveCount(0);
  await expectTouchTargets(page);
  await expectNoSidewaysScroll(page);

  // --- Nothing to finalise yet -------------------------------------------------
  const finalise = page.getByRole("button", { name: en.prescriptions.finalize });
  await finalise.click();
  await expect(page.getByText(en.errors.confirmRequired)).toBeVisible();
  await page.getByLabel(en.prescriptions.finalizeConfirm).check();
  await finalise.click();
  await expect(page.getByText(en.errors.prcMissing)).toBeVisible();

  // --- Add medicines ---------------------------------------------------------------
  const add = page.getByRole("button", { name: en.prescriptions.addItem });
  await add.click();
  await expect(page.getByText(en.errors.required).first()).toBeVisible();
  await page.getByLabel(en.prescriptions.genericName).fill("Sample medicine one");
  await page.getByLabel(en.prescriptions.strength).fill("000 mg/5 mL");
  await page.locator('input[name="form"]').fill("syrup");
  await page.locator('input[name="dose"]').fill("0 mL");
  await page.getByLabel(en.prescriptions.frequency).fill("as written by the doctor");
  await page.getByLabel(en.prescriptions.saveFavourite).check();
  await add.click();
  const items = page.getByTestId("rx-items");
  await expect(items).toContainText("Sample medicine one 000 mg/5 mL syrup");
  await expect(page.getByLabel(en.prescriptions.genericName)).toHaveValue("");

  await page.getByLabel(en.prescriptions.genericName).fill("Sample controlled item");
  await page.getByLabel(en.prescriptions.dangerous).check();
  await add.click();
  await expect(page.getByTestId("dangerous-items")).toContainText(
    "Sample controlled item",
  );
  await expect(items.getByText(en.prescriptions.dangerousMark)).toBeVisible();
  await expect(page.getByTestId("favourites")).toContainText("Sample medicine one");

  // --- The licence number is needed to sign ---------------------------------------
  await page.getByLabel(en.prescriptions.finalizeConfirm).check();
  await finalise.click();
  await expect(page.getByText(en.errors.prcMissing)).toBeVisible();
  await expect(page.getByTestId("rx-status")).toHaveText(en.prescriptions.status.draft);

  await setLicence(page);

  await page.goto(rxUrl);
  await page.getByLabel(en.prescriptions.finalizeConfirm).check();
  await page.getByRole("button", { name: en.prescriptions.finalize }).click();
  await expect(page.getByTestId("rx-status")).toHaveText(en.prescriptions.status.final);
  // The printed sheet leaves out the dangerous drug and carries the licence number.
  await expect(page.getByTestId("rx-items")).toContainText("Sample medicine one");
  await expect(page.getByTestId("rx-items")).not.toContainText("Sample controlled item");
  await expect(page.getByTestId("dangerous-items")).toContainText(
    "Sample controlled item",
  );
  await expect(page.getByTestId("signature-block")).toContainText("PRC Lic. No. 0000000");
  await expect(page.getByTestId("letterhead")).toContainText("Dr. Test Owner");
  await expect(page.getByRole("button", { name: en.common.print })).toBeVisible();
  await expect(page.getByRole("button", { name: en.prescriptions.addItem })).toHaveCount(
    0,
  );
  await expectTouchTargets(page);
  await expectNoSidewaysScroll(page);

  // --- The chart lists it; a new one can start from a favourite --------------------
  await page.goto(patientUrl);
  const list = page.getByTestId("prescription-list");
  await expect(list.getByRole("link")).toHaveCount(1);
  await expect(list).toContainText("2 item(s)");
  await expect(list).toContainText(en.prescriptions.status.final);
  await page
    .getByTestId("prescription-card")
    .getByRole("button", { name: en.prescriptions.new })
    .click();
  await expect(page).toHaveURL(/\/prescriptions\/[0-9a-f-]{36}$/);
  expect(page.url()).not.toBe(rxUrl);
  await page.getByLabel(en.prescriptions.finalizeConfirm).check();
  await page.getByRole("button", { name: en.prescriptions.finalize }).click();
  await expect(page.getByText(en.errors.prescriptionEmpty)).toBeVisible();
  await page
    .getByTestId("favourites")
    .getByRole("button", { name: en.prescriptions.useFavourite })
    .click();
  await expect(page.getByTestId("rx-items")).toContainText("Sample medicine one");
  await page
    .getByTestId("rx-items")
    .getByRole("button", { name: en.prescriptions.removeItem })
    .click();
  await expect(page.getByText(en.prescriptions.noItems)).toBeVisible();

  // --- Void the final one -------------------------------------------------------------
  await page.goto(rxUrl);
  await page.getByLabel(en.prescriptions.voidConfirm).check();
  await page.getByRole("button", { name: en.prescriptions.void }).click();
  await expect(page.getByTestId("rx-status")).toHaveText(en.prescriptions.status.void);
  await expect(page.getByText(en.prescriptions.voidNotice)).toBeVisible();
  await expect(page.getByRole("button", { name: en.common.print })).toHaveCount(0);
});

test("issue a certificate and keep a file on the chart", async ({ page }, testInfo) => {
  test.setTimeout(150_000);
  const clinicUrl = await setUpClinic(page, testInfo);
  const patientUrl = await registerPatient(page, clinicUrl, "0917 000 0502");

  // --- The clinic's own wording -------------------------------------------------------
  await page.goto(`${clinicUrl}/settings/templates`);
  const wording = page.getByLabel(
    `${en.documents.wording}: ${en.documents.types.fit_to_school}`,
  );
  await expect(wording).toHaveValue(/fit to attend school/);
  await wording.fill("TEST WORDING: {patient_name} ({age}) may go back to class.");
  await wording
    .locator("xpath=ancestor::form")
    .getByRole("button", { name: en.common.save })
    .click();
  await expect(page.getByText(en.common.saved)).toBeVisible();
  await expectTouchTargets(page);

  // --- A certificate needs the licence number ---------------------------------------
  await page.goto(patientUrl);
  const card = page.getByTestId("document-card");
  await expect(card).toContainText(en.documents.none);
  await card
    .getByLabel(en.documents.newCertificate)
    .selectOption({ label: en.documents.types.fit_to_school });
  await card.getByRole("button", { name: en.documents.start }).click();
  await expect(page).toHaveURL(/\/documents\/new\?type=fit_to_school$/);
  const body = page.getByLabel(en.documents.wording);
  await expect(body).toHaveValue(
    /^TEST WORDING: Golf Paper \(.+\) may go back to class\.$/,
  );
  await expect(page.getByRole("note")).toContainText(en.errors.prcMissing);
  await expectTouchTargets(page);
  await expectNoSidewaysScroll(page);
  await page.getByRole("button", { name: en.documents.issue }).click();
  await expect(page.getByRole("alert").getByText(en.errors.prcMissing)).toBeVisible();
  // What was typed is kept.
  await expect(body).toHaveValue(/^TEST WORDING/);

  await setLicence(page);

  await page.goto(`${patientUrl}/documents/new?type=fit_to_school`);
  await page
    .getByLabel(en.documents.wording)
    .fill("Golf Paper may go back to class. TEST.");
  await page.getByRole("button", { name: en.documents.issue }).click();
  await expect(page).toHaveURL(/\/documents\/[0-9a-f-]{36}$/);
  const sheet = page.getByTestId("certificate-sheet");
  await expect(sheet).toContainText("Golf Paper may go back to class. TEST.");
  await expect(sheet).toContainText(en.documents.types.fit_to_school);
  await expect(sheet.getByTestId("letterhead")).toContainText("Dr. Test Owner");
  await expect(sheet.getByTestId("signature-block")).toContainText(
    "PRC Lic. No. 0000000",
  );
  await expect(page.getByRole("button", { name: en.common.print })).toBeVisible();
  await expectTouchTargets(page);
  await expectNoSidewaysScroll(page);

  // --- Upload a file --------------------------------------------------------------------
  await page.goto(patientUrl);
  const documents = page.getByTestId("document-card");
  await expect(documents.getByTestId("document-list")).toContainText(
    en.documents.types.fit_to_school,
  );
  const upload = documents.getByRole("button", { name: en.documents.uploadButton });
  await documents.getByLabel(en.documents.fileTitle).fill("Test lab result");
  await documents.getByLabel(en.documents.file).setInputFiles({
    name: "notes.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("fake text file"),
  });
  await upload.click();
  await expect(documents.getByText(en.errors.attachmentType)).toBeVisible();

  const fakePdf = Buffer.from("%PDF-1.4\n% fake test file, not a real result\n%%EOF\n");
  await documents.getByLabel(en.documents.file).setInputFiles({
    name: "Test result (1).pdf",
    mimeType: "application/pdf",
    buffer: fakePdf,
  });
  await upload.click();
  await expect(documents.getByText(en.documents.uploaded)).toBeVisible();
  const link = documents.getByRole("link", { name: "Test lab result" });
  await expect(link).toBeVisible();
  await expectTouchTargets(page);
  await expectNoSidewaysScroll(page);

  // The link hands out the private file only through the signed-in session.
  const href = await link.getAttribute("href");
  const response = await page.request.get(href!);
  expect(response.status()).toBe(200);
  expect((await response.body()).equals(fakePdf)).toBe(true);

  // --- Take the file off the chart -----------------------------------------------------
  await documents
    .getByRole("listitem")
    .filter({ hasText: "Test lab result" })
    .getByRole("button", { name: en.documents.remove })
    .click();
  await expect(documents.getByRole("link", { name: "Test lab result" })).toHaveCount(0);
  expect((await page.request.get(href!)).status()).toBe(404);
});
