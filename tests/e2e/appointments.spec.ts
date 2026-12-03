import { expect, test, type Page } from "@playwright/test";

import { en } from "../../lib/i18n/en";
import { manilaIsoDate } from "../../lib/time";
import { expectNoSidewaysScroll, expectTouchTargets, setUpClinic } from "./helpers";

// All names and numbers here are fake.
async function registerChild(
  page: Page,
  clinicUrl: string,
  first: string,
  mobile: string,
) {
  await page.goto(`${clinicUrl}/patients/new`);
  await page.getByLabel(en.patients.mobile).fill(mobile);
  await page.getByLabel(en.patients.guardianName).fill("Testparent Queue");
  await page.getByLabel(en.patients.relationship).fill(en.relationships.mother);
  await page.getByLabel(en.patients.firstName).fill(first);
  await page.getByLabel(en.patients.lastName).fill("Queue");
  await page.getByLabel(en.patients.sex).selectOption({ label: en.sex.female });
  await page.getByLabel(en.patients.dob).fill("2024-05-05");
  await page.getByRole("button", { name: en.patients.save }).click();
  await expect(page).toHaveURL(/\/patients\/[0-9a-f-]{36}$/);
  return page.url();
}

test("book siblings, run the queue from arrival to done, and add a walk-in", async ({
  page,
}, testInfo) => {
  test.setTimeout(180_000);
  const clinicUrl = await setUpClinic(page, testInfo);
  const today = manilaIsoDate(new Date());

  // Empty Today page.
  await expect(page.getByText(en.appointments.noneExpected)).toBeVisible();
  await expectTouchTargets(page);
  await expectNoSidewaysScroll(page);

  const firstUrl = await registerChild(page, clinicUrl, "Alpha", "0917 000 0101");
  await registerChild(page, clinicUrl, "Bravo", "0917 000 0101");
  await registerChild(page, clinicUrl, "Charlie", "0917 000 0102");

  // --- Book both siblings into one slot ----------------------------------------
  await page.goto(firstUrl);
  await page.getByRole("link", { name: en.appointments.book }).click();
  await expect(
    page.getByRole("heading", { name: en.appointments.bookTitle }),
  ).toBeVisible();
  await expectTouchTargets(page);
  await expectNoSidewaysScroll(page);

  // Validation: no time yet.
  await page.getByRole("button", { name: en.appointments.book }).click();
  await expect(page.getByText(en.errors.time)).toBeVisible();

  await expect(page.getByLabel(/Queue, Alpha/)).toBeChecked();
  await page.getByLabel(/Queue, Bravo/).check();
  await expect(page.getByLabel(/Queue, Charlie/)).toHaveCount(0);
  await page.getByLabel(en.appointments.date).fill(today);
  await page.getByLabel(en.appointments.time).fill("23:30");
  await page
    .getByLabel(en.appointments.visitType)
    .selectOption({ label: en.visitTypes.vaccine_only });
  await page.getByRole("button", { name: en.appointments.book }).click();

  await expect(page).toHaveURL(/\/appointments\?date=/);
  await expect(page.getByRole("link", { name: /Queue, / })).toHaveCount(2);
  await expect(page.getByText(/11:30\sPM/).first()).toBeVisible();
  await expectTouchTargets(page);
  await expectNoSidewaysScroll(page);

  // Week view shows the same bookings.
  await page.getByRole("link", { name: en.appointments.week, exact: true }).click();
  await expect(page.getByRole("link", { name: /Queue, / })).toHaveCount(2);
  await expectNoSidewaysScroll(page);

  // --- Arrival puts the child in the queue ---------------------------------------
  await page.goto(clinicUrl);
  const expected = page.getByTestId("expected-list");
  await expect(expected.getByRole("listitem")).toHaveCount(2);
  await expected
    .getByRole("listitem")
    .filter({ hasText: "Queue, Alpha" })
    .getByRole("button", { name: en.appointments.arrived })
    .click();
  const waiting = page.getByTestId("queue-waiting");
  await expect(waiting.getByRole("link", { name: "Queue, Alpha" })).toBeVisible();
  await expect(waiting.getByText("No. 1")).toBeVisible();
  await expect(expected.getByRole("listitem")).toHaveCount(1);

  // The other sibling does not come.
  await expected.getByRole("button", { name: en.appointments.noShow }).click();
  await expect(page.getByText(en.appointments.noneExpected)).toBeVisible();

  // --- Walk-in ---------------------------------------------------------------------
  await page.getByRole("link", { name: en.queue.addWalkIn }).click();
  await page.getByLabel(en.patients.searchLabel).fill("charlie");
  await page.getByRole("button", { name: en.patients.search }).click();
  await page.getByRole("link", { name: /Queue, Charlie/ }).click();
  await expectTouchTargets(page);
  await page.getByRole("button", { name: en.queue.add }).click();
  await expect(page).toHaveURL(/\/c\/[0-9a-f-]{36}$/);
  await expect(waiting.getByRole("link", { name: "Queue, Charlie" })).toBeVisible();
  await expect(waiting.getByText("No. 2")).toBeVisible();
  await expectTouchTargets(page);
  await expectNoSidewaysScroll(page);

  // The same child cannot be queued twice.
  await page.goto(`${clinicUrl}/queue/new`);
  await page.getByRole("link", { name: /Queue, Charlie/ }).click();
  await page.getByRole("button", { name: en.queue.add }).click();
  await expect(page.getByText(en.errors.alreadyInQueue)).toBeVisible();

  // --- Doctor calls the next patient, then billing, then done ----------------------
  await page.goto(clinicUrl);
  const next = page.getByTestId("next-patient");
  await expect(next).toContainText("Queue, Alpha");
  await next.getByRole("button", { name: en.queue.callNext }).click();
  const withDoctor = page.getByTestId("queue-with_doctor");
  await expect(withDoctor.getByRole("link", { name: "Queue, Alpha" })).toBeVisible();
  await expect(next).toContainText(en.queue.nowSeeing);
  await expect(next).toContainText("Queue, Charlie");

  await withDoctor.getByRole("button", { name: en.queue.toBilling }).click();
  const billing = page.getByTestId("queue-billing");
  await expect(billing.getByRole("link", { name: "Queue, Alpha" })).toBeVisible();
  await billing.getByRole("button", { name: en.queue.finish }).click();
  await expect(
    page.getByTestId("queue-finished").getByRole("link", { name: "Queue, Alpha" }),
  ).toBeVisible();

  // Removing a walk-in takes it off the board.
  await waiting.getByRole("button", { name: en.queue.remove }).click();
  await expect(waiting.getByText(en.queue.empty)).toBeVisible();

  // The finished visit completed its appointment.
  await page.goto(`${clinicUrl}/appointments`);
  await expect(page.getByText(en.appointments.status.completed)).toBeVisible();
  await expect(page.getByText(en.appointments.status.no_show)).toBeVisible();
});
