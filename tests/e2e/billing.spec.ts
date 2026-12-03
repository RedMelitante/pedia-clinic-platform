import { expect, test } from "@playwright/test";

import { en } from "../../lib/i18n/en";
import {
  expectNoSidewaysScroll,
  expectTouchTargets,
  openNav,
  setUpClinic,
} from "./helpers";

// All people, prices, HMOs and reference numbers here are fake.
test("price list, charges, payments, daily sales and reminder settings", async ({
  page,
}, testInfo) => {
  test.setTimeout(180_000);
  const clinicUrl = await setUpClinic(page, testInfo);

  // --- Price list and HMO list ---------------------------------------------------
  await page.goto(`${clinicUrl}/settings`);
  await page.getByRole("link", { name: en.billing.pricesLink }).click();
  await expect(page.getByRole("heading", { name: en.billing.pricesTitle })).toBeVisible();
  await expect(page.getByText(en.billing.noPrices)).toBeVisible();
  await page.locator("#new-name").fill("Sample consult");
  await page.locator("#new-price").fill("five hundred");
  await page.getByRole("button", { name: en.billing.addPrice }).click();
  await expect(page.getByText(en.errors.amount)).toBeVisible();
  await page.locator("#new-price").fill("500");
  await page.getByRole("button", { name: en.billing.addPrice }).click();
  const priceList = page.getByTestId("price-list");
  await expect(priceList.locator('input[name="name"]')).toHaveValue("Sample consult");
  await expect(priceList.locator('input[name="price"]')).toHaveValue("500.00");
  await priceList.locator('input[name="price"]').fill("550.50");
  await priceList.getByRole("button", { name: en.common.save }).click();
  await expect(priceList.getByText(en.billing.priceSaved)).toBeVisible();

  const hmoList = page.getByTestId("hmo-list");
  await hmoList.locator("#hmo-name").fill("Sample HMO");
  await hmoList.getByRole("button", { name: en.billing.addHmo }).click();
  await expect(hmoList.getByRole("listitem")).toContainText("Sample HMO");
  await hmoList.locator("#hmo-name").fill("sample hmo");
  await hmoList.getByRole("button", { name: en.billing.addHmo }).click();
  await expect(hmoList.getByText(en.errors.hmoDuplicate)).toBeVisible();
  await expectTouchTargets(page);
  await expectNoSidewaysScroll(page);

  // --- A patient's bill ------------------------------------------------------------
  await page.goto(`${clinicUrl}/patients/new`);
  await page.getByLabel(en.patients.mobile).fill("0917 000 0601");
  await page.getByLabel(en.patients.guardianName).fill("Testparent Bill");
  await page.getByLabel(en.patients.relationship).fill(en.relationships.mother);
  await page.getByLabel(en.patients.firstName).fill("Hotel");
  await page.getByLabel(en.patients.lastName).fill("Bill");
  await page.getByLabel(en.patients.sex).selectOption({ label: en.sex.male });
  await page.getByLabel(en.patients.dob).fill("2024-02-20");
  await page.getByRole("button", { name: en.patients.save }).click();
  await expect(page).toHaveURL(/\/patients\/[0-9a-f-]{36}$/);
  const patientUrl = page.url();
  await expect(page.getByTestId("message-card")).toContainText(en.reminders.noMessages);
  const billingCard = page.getByTestId("billing-card");
  await expect(billingCard).toContainText("Balance ₱0.00");
  await billingCard.getByRole("link", { name: en.billing.link }).click();
  await expect(page).toHaveURL(/\/billing$/);
  await expect(page.getByText(en.billing.internalNote)).toBeVisible();
  await expectTouchTargets(page);
  await expectNoSidewaysScroll(page);

  const charges = page.getByTestId("charges-card");
  const addCharge = charges.getByRole("button", { name: en.billing.addCharge });
  await addCharge.click();
  await expect(charges.getByText(en.errors.chargeNeedsItem)).toBeVisible();
  await charges
    .locator('select[name="priceItemId"]')
    .selectOption({ label: "Sample consult · ₱550.50" });
  await charges.locator('input[name="quantity"]').fill("2");
  await addCharge.click();
  await expect(charges.getByTestId("charge-list")).toContainText("Sample consult × 2");
  await expect(charges.getByTestId("charge-list")).toContainText("₱1,101.00");

  await charges.locator('input[name="description"]').fill("Sample supply");
  await charges.locator("#charge-amount").fill("100");
  await addCharge.click();
  await expect(charges.getByTestId("charge-list")).toContainText("Sample supply × 1");
  const balance = page.getByTestId("billing-balance");
  await expect(balance).toHaveText("₱1,201.00");

  // --- Payments ------------------------------------------------------------------------
  const payments = page.getByTestId("payments-card");
  const addPayment = payments.getByRole("button", { name: en.billing.addPayment });
  await payments.locator("#payment-amount").fill("0");
  await addPayment.click();
  await expect(payments.getByText(en.errors.amountZero)).toBeVisible();
  await payments.locator("#payment-amount").fill("500");
  await addPayment.click();
  await expect(balance).toHaveText("₱701.00");

  await payments
    .locator('select[name="method"]')
    .selectOption({ label: en.billing.methods.hmo });
  await payments.locator("#payment-amount").fill("601");
  await addPayment.click();
  await expect(payments.getByText(en.errors.hmoRequired)).toBeVisible();
  await expect(payments.getByText(en.errors.loaRequired)).toBeVisible();
  await payments.locator('select[name="hmoId"]').selectOption({ label: "Sample HMO" });
  await payments.locator('input[name="hmoLoaNo"]').fill("LOA-FAKE-1");
  await addPayment.click();
  await expect(payments.getByTestId("payment-list")).toContainText("HMO · Sample HMO");
  await expect(payments.getByTestId("payment-list")).toContainText("LOA LOA-FAKE-1");
  await expect(balance).toHaveText("₱100.00");

  await payments
    .locator('select[name="method"]')
    .selectOption({ label: en.billing.methods.gcash });
  await payments.locator("#payment-amount").fill("100");
  await payments.locator('input[name="reference"]').fill("REF-FAKE-9");
  await addPayment.click();
  await expect(balance).toHaveText("₱0.00");

  // --- Void a wrong entry: needs a reason, stays visible ----------------------------
  const gcash = payments.getByRole("listitem").filter({ hasText: "REF-FAKE-9" });
  await gcash.getByText(en.billing.void, { exact: true }).first().click();
  await gcash.getByRole("button", { name: en.billing.void }).click();
  await expect(gcash.getByText(en.errors.required)).toBeVisible();
  await gcash.getByLabel(en.billing.voidReason).fill("Entered twice");
  await gcash.getByRole("button", { name: en.billing.void }).click();
  await expect(balance).toHaveText("₱100.00");
  await expect(
    payments.getByRole("listitem").filter({ hasText: "REF-FAKE-9" }),
  ).toContainText("Voided: Entered twice");
  await expectTouchTargets(page);
  await expectNoSidewaysScroll(page);

  await page.goto(patientUrl);
  await expect(page.getByTestId("billing-card")).toContainText("Balance ₱100.00");

  // --- Daily sales summary and reports ------------------------------------------------
  const nav = await openNav(page);
  await nav.getByRole("link", { name: en.nav.reports }).click();
  await expect(page.getByRole("heading", { name: en.reports.title })).toBeVisible();
  await page.getByRole("main").getByRole("link", { name: en.reports.today }).click();
  await expect(page.getByTestId("total-received")).toHaveText("₱1,101.00");
  await expect(page.getByTestId("report-revenue")).toContainText("₱1,201.00");
  await expect(page.getByTestId("patients-seen")).toHaveText("0");
  await expectTouchTargets(page);
  await expectNoSidewaysScroll(page);

  await page.getByRole("link", { name: en.reports.salesLink }).click();
  await expect(page.getByRole("heading", { name: en.reports.salesTitle })).toBeVisible();
  await expect(page.getByTestId("sales-cash")).toHaveText("₱500.00");
  await expect(page.getByTestId("sales-hmo")).toHaveText("₱601.00");
  await expect(page.getByTestId("sales-gcash")).toHaveText("₱0.00");
  await expect(page.getByTestId("sales-received")).toHaveText("₱1,101.00");
  await expect(page.getByTestId("sales-charged")).toHaveText("₱1,201.00");
  await expect(page.getByTestId("sales-payments").getByRole("listitem")).toHaveCount(2);
  await expect(page.getByTestId("sales-payments")).toContainText("Hotel Bill");
  await expect(page.getByTestId("sales-totals")).toContainText("1 voided");
  await expect(page.getByRole("button", { name: en.common.print })).toBeVisible();
  await expectTouchTargets(page);
  await expectNoSidewaysScroll(page);

  // --- Reminder settings ------------------------------------------------------------------
  await page.goto(`${clinicUrl}/settings/reminders`);
  await expect(page.getByText(en.reminders.notConnected)).toBeVisible();
  await expect(page.getByTestId("vaccine-reminders-blocked")).toBeVisible();
  const appointment = page.getByTestId("reminder-appointment");
  await expect(appointment.getByRole("heading")).toContainText(en.reminders.off);
  await expect(appointment.locator("textarea")).toHaveValue(/has an appointment on/);
  await appointment.getByRole("checkbox").check();
  await appointment.locator('input[name="daysOffset"]').fill("99");
  await appointment.getByRole("button", { name: en.common.save }).click();
  await expect(appointment.getByText(en.errors.daysOffset)).toBeVisible();
  await appointment.locator('input[name="daysOffset"]').fill("2");
  await appointment.getByRole("button", { name: en.common.save }).click();
  await expect(appointment.getByText(en.common.saved)).toBeVisible();
  await expect(appointment.getByRole("heading")).toContainText(en.reminders.on);
  await expect(
    page.getByTestId("reminder-vaccine_due").getByRole("heading"),
  ).toContainText(en.reminders.off);
  await expectTouchTargets(page);
  await expectNoSidewaysScroll(page);
});
