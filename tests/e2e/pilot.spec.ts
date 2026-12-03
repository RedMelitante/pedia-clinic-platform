import { expect, test } from "@playwright/test";

import { en } from "../../lib/i18n/en";
import { expectNoSidewaysScroll, expectTouchTargets, setUpClinic } from "./helpers";

// All people here are fake.
test("legal pages are open to everyone and say they are drafts", async ({ page }) => {
  const response = await page.goto("/sign-in");
  const headers = response!.headers();
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["strict-transport-security"]).toContain("max-age=");
  expect(headers["x-frame-options"]).toBe("DENY");

  await page.getByRole("link", { name: en.legal.privacy }).click();
  await expect(page.getByRole("heading", { name: en.legal.privacy })).toBeVisible();
  await expect(page.getByTestId("legal-draft")).toContainText(en.legal.draftTitle);
  await expect(page.getByRole("heading", { level: 2 }).first()).toBeVisible();
  await expectTouchTargets(page);
  await expectNoSidewaysScroll(page);
  await page.getByRole("link", { name: en.legal.dpa }).click();
  await expect(page.getByRole("heading", { name: en.legal.dpa })).toBeVisible();
  expect((await page.goto("/legal/unknown"))!.status()).toBe(404);
});

test("import a patient list and see it in the activity log", async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  const clinicUrl = await setUpClinic(page, testInfo);
  await page.goto(`${clinicUrl}/settings`);
  await page.getByRole("link", { name: en.import.link }).click();
  await expect(page.getByRole("heading", { name: en.import.title })).toBeVisible();
  await expectTouchTargets(page);
  await expectNoSidewaysScroll(page);

  const header =
    "first_name,middle_name,last_name,sex,date_of_birth,guardian_name,relationship,mobile,email";
  const upload = async (lines: string[]) => {
    await page.getByLabel(en.import.file).setInputFiles({
      name: "patients.csv",
      mimeType: "text/csv",
      buffer: Buffer.from([header, ...lines].join("\n")),
    });
    await page.getByRole("button", { name: en.import.submit }).click();
  };

  // A mistake anywhere means nothing is imported.
  await upload([
    "India,,Import,female,2024-03-03,Testparent Import,Mother,0917 000 0701,",
    "Juliet,,Import,boyish,2025-13-01,Testparent Import,Mother,0917 000 0701,",
  ]);
  await expect(page.getByText(en.import.errors.notImported)).toBeVisible();
  const detail = page.getByTestId("form-error-detail");
  await expect(detail).toContainText("Line 3, sex: Use male or female.");
  await expect(detail).toContainText(
    "Line 3, date_of_birth: Use a date like 2024-01-31.",
  );
  await page.goto(`${clinicUrl}/patients`);
  await expect(page.getByText("Import, India")).toHaveCount(0);

  await page.goto(`${clinicUrl}/settings/import`);
  await upload([
    "India,,Import,female,2024-03-03,Testparent Import,Mother,0917 000 0701,",
    "Juliet,,Import,male,2025-04-04,Testparent Import,Mother,0917 000 0701,",
  ]);
  await expect(page.getByText(en.import.done)).toBeVisible();
  await expect(page.getByTestId("form-detail")).toHaveText(
    "Imported: 2. Already on file and skipped: 0.",
  );
  // Importing the same file again adds nothing.
  await upload([
    "India,,Import,female,2024-03-03,Testparent Import,Mother,0917 000 0701,",
    "Juliet,,Import,male,2025-04-04,Testparent Import,Mother,0917 000 0701,",
  ]);
  await expect(page.getByTestId("form-detail")).toHaveText(
    "Imported: 0. Already on file and skipped: 2.",
  );

  await page.goto(`${clinicUrl}/patients`);
  await page.getByRole("link", { name: /Import, India/ }).click();
  await expect(page.getByRole("heading", { name: "India Import" })).toBeVisible();
  // The imported siblings were linked through the shared guardian.
  await expect(page.getByRole("link", { name: /Juliet Import/ })).toBeVisible();
  await expect(page.getByText(en.patients.consentNo)).toBeVisible();

  // --- Activity log (owner) ------------------------------------------------------------
  await page.goto(`${clinicUrl}/settings`);
  await page.getByRole("link", { name: en.audit.link }).click();
  await expect(page.getByRole("heading", { name: en.audit.title })).toBeVisible();
  const list = page.getByTestId("audit-list");
  await expect(list).toContainText("Dr. Test Owner");
  await expect(list).toContainText("Opened · patients");
  await expect(list).toContainText("Added · patient import");
  await page.getByRole("link", { name: en.audit.actions.view }).click();
  await expect(page.getByTestId("audit-list")).not.toContainText("Added");
  await expectTouchTargets(page);
  await expectNoSidewaysScroll(page);
});
