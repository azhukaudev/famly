import type { Page } from "@playwright/test";

import { day, expect, pick, stat, test } from "./app.fixture.ts";
import type { Rows } from "./app.ts";

const TODAY = day(0);

const YESTERDAY = day(-1);

const ALL = "/transactions";

const INCOMES = "/transactions?kind=income";

const AMOUNT = "Amount (EUR)";

const OPEN = ["aria-current", "page"] as const;

const transaction = (
  householdId: string,
  row: Record<string, string | number>
) =>
  [
    "transaction",
    {
      id: crypto.randomUUID(),
      household_id: householdId,
      amount: 1000,
      date: TODAY,
      ...row,
    },
  ] satisfies Rows[number];

const bothKindsOnTwoDays = (householdId: string) => [
  transaction(householdId, { kind: "spend", note: "Lunch" }),
  transaction(householdId, { kind: "income", note: "Salary" }),
  transaction(householdId, { kind: "spend", note: "Taxi", date: YESTERDAY }),
  transaction(householdId, { kind: "income", note: "Gift", date: YESTERDAY }),
];

const paidRent = (householdId: string) => {
  const categoryId = crypto.randomUUID();
  const billId = crypto.randomUUID();

  return [
    ["category", { household_id: householdId, id: categoryId, name: "Home" }],
    [
      "bill",
      { household_id: householdId, id: billId, name: "Rent", amount: 1000 },
    ],
    [
      "period",
      {
        household_id: householdId,
        id: crypto.randomUUID(),
        start_date: day(-5),
        end_date: day(20),
      },
    ],
    transaction(householdId, {
      kind: "spend",
      note: "Flat",
      category_id: categoryId,
      bill_id: billId,
    }),
  ] satisfies Rows;
};

const rowOf = (page: Page, note: string) =>
  page.getByRole("row").filter({ hasText: note });

const notes = (page: Page) =>
  page.getByRole("cell", { name: /^(?:Lunch|Salary|Taxi|Gift)$/u });

const kindLink = (page: Page, name: string) =>
  page
    .getByRole("navigation", { name: "Kind" })
    .getByRole("link", { name, exact: true });

const dialogOf = (page: Page) => page.getByRole("dialog");

const openAddDialog = async (page: Page) => {
  await page.getByRole("button", { name: "Add transaction" }).click();
};

test.describe("the transactions page", () => {
  test("shows a spend with its category, and an income as money coming in", async ({
    page,
    household,
  }) => {
    await household.insert(bothKindsOnTwoDays(household.id));

    await page.goto(ALL);
    await expect(page).toHaveTitle("Transactions · Famly");
    await expect(notes(page)).toHaveCount(4);
    await expect(kindLink(page, "All")).toHaveAttribute(...OPEN);
    await expect(rowOf(page, "Lunch")).toContainText(/Uncategorized.*[^+]€10/u);
    await expect(rowOf(page, "Salary")).toContainText(/Income.*\+€10\.00/u);
  });

  test("a link shows one kind, and keeps the day", async ({
    page,
    household,
  }) => {
    await household.insert(bothKindsOnTwoDays(household.id));

    await page.goto(`${ALL}?date=${YESTERDAY}`);
    await kindLink(page, "Spends").click();
    await expect(notes(page)).toHaveText(["Taxi"]);
    await expect(page).toHaveURL(`${ALL}?kind=spend&date=${YESTERDAY}`);
    await expect(kindLink(page, "Spends")).toHaveAttribute(...OPEN);
    await expect(kindLink(page, "All")).not.toHaveAttribute(...OPEN);
  });

  test("the link to all shows both kinds of the day", async ({
    page,
    household,
  }) => {
    await household.insert(bothKindsOnTwoDays(household.id));

    await page.goto(`${INCOMES}&date=${YESTERDAY}`);
    await expect(notes(page)).toHaveText(["Gift"]);
    await expect(kindLink(page, "Incomes")).toHaveAttribute(...OPEN);
    await kindLink(page, "All").click();
    await expect(notes(page)).toHaveCount(2);
    await expect(page).toHaveURL(`${ALL}?date=${YESTERDAY}`);
  });

  test("closing the day keeps the kind", async ({ page, household }) => {
    await household.insert(bothKindsOnTwoDays(household.id));

    await page.goto(`/transactions?kind=income&date=${YESTERDAY}`);
    await page.getByRole("link", { name: "show all incomes" }).click();
    await expect(notes(page)).toHaveText(["Salary", "Gift"]);
    await expect(page).toHaveURL(INCOMES);

    await page.goto(`/transactions?date=${YESTERDAY}`);
    await page.getByRole("link", { name: "show all transactions" }).click();
    await expect(notes(page)).toHaveCount(4);
  });

  test("a part of the address that makes no sense is dropped, and the other part kept", async ({
    page,
    household,
  }) => {
    await household.insert(bothKindsOnTwoDays(household.id));

    await page.goto(`/transactions?kind=transfer&date=${YESTERDAY}`);
    await expect(kindLink(page, "All")).toHaveAttribute(...OPEN);
    await expect(notes(page)).toHaveCount(2);

    await page.goto("/transactions?kind=income&date=tomorrow");
    await expect(kindLink(page, "Incomes")).toHaveAttribute(...OPEN);
    await expect(notes(page)).toHaveText(["Salary", "Gift"]);
  });

  test("an empty list says what there is none of", async ({
    page,
    household: _,
  }) => {
    await page.goto(ALL);
    await expect(page.getByText("No transactions yet.")).toBeVisible();

    await kindLink(page, "Incomes").click();
    await expect(page.getByText("No incomes yet.")).toBeVisible();

    await page.goto("/transactions?kind=spend&date=2026-12-27");
    await expect(page.getByText("No spends on Dec 27, 2026.")).toBeVisible();
  });

  test("a day on Overview leads to its spends", async ({ page, household }) => {
    await household.insert(bothKindsOnTwoDays(household.id));

    const today = new Date(TODAY).toLocaleDateString("en", {
      dateStyle: "medium",
      timeZone: "UTC",
    });

    await page.goto("/");
    await page.getByRole("link", { name: `${today} · €10.00` }).click();
    await expect(page).toHaveURL(`/transactions?kind=spend&date=${TODAY}`);
    await expect(notes(page)).toHaveText(["Lunch"]);
  });

  test("nothing sticks out on a small phone", async ({ page, household }) => {
    await household.insert(bothKindsOnTwoDays(household.id));
    await page.setViewportSize({ width: 320, height: 800 });

    await page.goto(`/transactions?kind=spend&date=${TODAY}`);
    await expect(
      page.getByRole("button", { name: "Add transaction" })
    ).toBeInViewport({ ratio: 1 });
    await expect(kindLink(page, "Incomes")).toBeInViewport({ ratio: 1 });

    const hidden = await page.evaluate(
      () => document.documentElement.scrollWidth - document.body.clientWidth
    );

    expect(hidden).toBe(0);
  });
});

test.describe("the transaction dialog", () => {
  test("starts with a spend, and with the amount", async ({
    page,
    household: _,
  }) => {
    await page.goto(ALL);
    await openAddDialog(page);
    await expect(page.getByRole("radio", { name: "Spend" })).toBeChecked();
    await page.keyboard.type("12.34");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("cell", { name: "€12.34" })).toBeVisible();
  });

  test("starts with an income in the list of incomes, so it shows up there", async ({
    page,
    household: _,
  }) => {
    await page.goto(INCOMES);
    await openAddDialog(page);
    await expect(page.getByRole("radio", { name: "Income" })).toBeChecked();
    await dialogOf(page).getByLabel(AMOUNT).fill("2000");
    await dialogOf(page).getByRole("button", { name: "Add income" }).click();
    await expect(page.getByRole("cell", { name: "+€2,000.00" })).toBeVisible();
  });

  test("keeps what was typed when the kind changes back and forth", async ({
    page,
    household,
  }) => {
    await household.insert(paidRent(household.id));
    const dialog = dialogOf(page);
    const category = dialog.getByLabel("Category");
    const bill = dialog.getByLabel("Bill");

    await page.goto(ALL);
    await openAddDialog(page);
    await dialog.getByLabel(AMOUNT).fill("12.34");
    await category.click();
    await page.getByRole("option", { name: "Home" }).click();
    await bill.click();
    await page.getByRole("option", { name: "Rent" }).click();
    await dialog.getByLabel("Note").fill("Deposit");

    await pick(page, "Income");
    await expect(category).toBeHidden();
    await expect(dialog.getByLabel(AMOUNT)).toHaveValue("12.34");

    await pick(page, "Spend");
    await expect(category).toHaveText("Home");
    await expect(bill).toHaveText("Rent");
    await dialog.getByRole("button", { name: "Add spend" }).click();
    await expect(rowOf(page, "Deposit")).toContainText("Home");
  });

  test("turns a spend into an income, which pays no bill anymore", async ({
    page,
    household,
  }) => {
    await household.insert(paidRent(household.id));
    const dialog = dialogOf(page);

    await page.goto(ALL);
    await rowOf(page, "Flat")
      .getByRole("button", { name: "Edit spend" })
      .click();
    await pick(page, "Income");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(rowOf(page, "Flat")).toContainText(/Income.*\+€10\.00/u);
    await expect(rowOf(page, "Flat")).not.toContainText("Home");

    await page.getByRole("link", { name: "Overview" }).click();
    await expect(stat(page, "Earned")).toContainText("10.00");
    await expect(stat(page, "Spent")).toHaveText(/^0\.00/u);
    await expect(stat(page, "To pay")).toContainText("10.00");
  });

  test("typing a new amount right away replaces the old one", async ({
    page,
    household,
  }) => {
    await household.insert(bothKindsOnTwoDays(household.id));

    await page.goto(ALL);
    await rowOf(page, "Lunch")
      .getByRole("button", { name: "Edit spend" })
      .click();
    await expect(dialogOf(page).getByLabel(AMOUNT)).toBeFocused();
    await page.keyboard.type("25");
    await page.keyboard.press("Enter");
    await expect(rowOf(page, "Lunch")).toContainText("€25.00");
  });

  test("everything in it can be reached on a small phone", async ({
    page,
    household,
  }) => {
    await household.insert(paidRent(household.id));
    await page.setViewportSize({ width: 320, height: 568 });
    const dialog = dialogOf(page);
    const cancel = dialog.getByRole("button", { name: "Cancel" });

    await page.goto(ALL);
    await openAddDialog(page);
    await expect(dialog.getByRole("heading")).toBeInViewport({ ratio: 1 });
    await expect(dialog.getByRole("button", { name: "Close" })).toBeInViewport({
      ratio: 1,
    });
    await expect(
      dialog.getByRole("button", { name: "Add spend" })
    ).toBeInViewport({ ratio: 1 });
    await cancel.scrollIntoViewIfNeeded();
    await expect(cancel).toBeInViewport({ ratio: 1 });
  });

  test("lets the keyboard go round, also when it is an income", async ({
    page,
    household: _,
  }) => {
    await page.goto(INCOMES);
    await openAddDialog(page);
    await expect(dialogOf(page).getByLabel(AMOUNT)).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(page.getByRole("radio", { name: "Income" })).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(
      dialogOf(page).getByRole("button", { name: "Close" })
    ).toBeFocused();
  });
});
