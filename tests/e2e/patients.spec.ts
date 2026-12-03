import { expect, test, type Page } from "@playwright/test";

import { formatPediatricAge } from "../../lib/clinical/age";
import { en } from "../../lib/i18n/en";
import { manilaIsoDate } from "../../lib/time";
import { expectNoSidewaysScroll, expectTouchTargets, setUpClinic } from "./helpers";

// All names and numbers here are fake.
async function fillChild(
  page: Page,
  child: { first: string; last: string; sex: string; dob: string; allergies?: string },
) {
  await page.getByLabel(en.patients.firstName).fill(child.first);
  await page.getByLabel(en.patients.lastName).fill(child.last);
  await page.getByLabel(en.patients.sex).selectOption({ label: child.sex });
  await page.getByLabel(en.patients.dob).fill(child.dob);
  if (child.allergies) await page.getByLabel(en.patients.allergies).fill(child.allergies);
}

test("register siblings, reuse the guardian, search, and manage consent", async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  const clinicUrl = await setUpClinic(page, testInfo);
  const today = manilaIsoDate(new Date());

  await page.goto(`${clinicUrl}/patients`);
  await expect(page.getByText(en.patients.empty)).toBeVisible();
  await expectTouchTargets(page);

  // --- First child, new guardian, consent given -----------------------------
  await page.getByRole("link", { name: en.patients.register }).click();
  await expect(
    page.getByRole("heading", { name: en.patients.registerTitle }),
  ).toBeVisible();
  await expectNoSidewaysScroll(page);
  await expectTouchTargets(page);

  await page.getByLabel(en.patients.mobile).fill("0917 000 0001");
  await page.getByLabel(en.patients.guardianName).fill("Testparent Sample");
  await page.getByLabel(en.patients.relationship).fill(en.relationships.mother);
  await page.getByLabel(en.patients.consent).check();
  await fillChild(page, {
    first: "Firstchild",
    last: "Sample",
    sex: en.sex.female,
    dob: "2024-08-03",
    allergies: "Sample allergen A, Sample allergen B",
  });
  await page.getByLabel(en.patients.birthWeight).fill("3100");
  await page.getByRole("button", { name: en.patients.save }).click();

  await expect(page).toHaveURL(/\/patients\/[0-9a-f-]{36}$/);
  const firstChildUrl = page.url();
  await expect(
    page.getByRole("heading", { level: 1, name: "Firstchild Sample" }),
  ).toBeVisible();
  await expect(page.getByTestId("patient-age")).toHaveText(
    formatPediatricAge("2024-08-03", today),
  );
  await expect(page.getByTestId("patient-allergies")).toContainText(
    "Sample allergen A, Sample allergen B",
  );
  await expect(page.getByText("0917 000 0001")).toBeVisible();
  await expect(page.getByText(en.patients.consentYes)).toBeVisible();
  await expect(page.getByText(en.patients.noSiblings)).toBeVisible();
  await expectNoSidewaysScroll(page);
  await expectTouchTargets(page);

  // --- Validation ------------------------------------------------------------
  await page.goto(`${clinicUrl}/patients/new`);
  await page.getByLabel(en.patients.mobile).fill("12345");
  await page.getByLabel(en.patients.guardianName).fill("Someone");
  await page.getByLabel(en.patients.relationship).fill(en.relationships.father);
  await fillChild(page, {
    first: "Bad",
    last: "Input",
    sex: en.sex.male,
    dob: "2025-01-01",
  });
  await page.getByLabel(en.patients.birthWeight).fill("31");
  await page.getByRole("button", { name: en.patients.save }).click();
  await expect(page.getByText(en.errors.mobile)).toBeVisible();
  await expect(page.getByText(en.errors.outOfRange)).toBeVisible();

  // --- Sibling: same mobile typed another way reuses the guardian ------------
  await page.goto(`${clinicUrl}/patients/new`);
  await page.getByLabel(en.patients.mobile).fill("+63 917 000 0001");
  await page.getByLabel(en.patients.guardianName).click();
  const match = page.getByTestId("guardian-match");
  await expect(match).toContainText("Testparent Sample");
  await expect(match).toContainText("Firstchild");
  await page.getByLabel(en.patients.guardianName).fill("Testparent Sample");
  await page.getByLabel(en.patients.relationship).fill(en.relationships.mother);
  await fillChild(page, {
    first: "Secondchild",
    last: "Sample",
    sex: en.sex.male,
    dob: today,
  });
  await page.getByRole("button", { name: en.patients.save }).click();

  await expect(
    page.getByRole("heading", { level: 1, name: "Secondchild Sample" }),
  ).toBeVisible();
  await expect(page.getByTestId("patient-age")).toHaveText("0 d");
  await expect(page.getByRole("link", { name: /Firstchild Sample/ })).toBeVisible();
  await expect(page.getByText(en.patients.noKnownAllergies)).toBeVisible();

  // --- Search by child, guardian and mobile ----------------------------------
  const search = async (term: string) => {
    await page.goto(`${clinicUrl}/patients`);
    await page.getByLabel(en.patients.searchLabel).fill(term);
    await page.getByRole("button", { name: en.patients.search }).click();
  };
  await search("firstchild");
  await expect(page.getByRole("link", { name: /Sample, Firstchild/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Sample, Secondchild/ })).toHaveCount(0);
  await search("testparent");
  await expect(page.getByRole("link", { name: /Sample, / })).toHaveCount(2);
  await search("09170000001");
  await expect(page.getByRole("link", { name: /Sample, / })).toHaveCount(2);
  await search("no-such-person");
  await expect(page.getByText(en.patients.noResults)).toBeVisible();

  // --- Second guardian and consent change -------------------------------------
  await page.goto(firstChildUrl);
  await page.getByLabel(en.patients.mobile).fill("09170000002");
  await page.getByLabel(en.patients.guardianName).fill("Testfather Sample");
  await page.getByLabel(en.patients.relationship).fill(en.relationships.father);
  await page.getByRole("button", { name: en.patients.add }).click();
  await expect(page.getByText("0917 000 0002")).toBeVisible();
  await expect(page.getByText(en.patients.consentNo)).toBeVisible();

  await page.getByRole("button", { name: en.patients.turnConsentOff }).click();
  await expect(page.getByText(en.patients.consentYes)).toHaveCount(0);

  // --- Edit ---------------------------------------------------------------------
  await page.getByRole("link", { name: en.patients.edit }).click();
  await expect(page.getByLabel(en.patients.firstName)).toHaveValue("Firstchild");
  await expect(page.getByLabel(en.patients.birthWeight)).toHaveValue("3100");
  await expectTouchTargets(page);
  await page.getByLabel(en.patients.middleName).fill("Middle");
  await page.getByRole("button", { name: en.patients.save }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Firstchild Middle Sample" }),
  ).toBeVisible();
});
