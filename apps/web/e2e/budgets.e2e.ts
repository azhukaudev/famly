import type { Page } from "@playwright/test";

import {
  confirmDelete,
  day,
  expect,
  signInElsewhere,
  stat,
  test,
} from "./app.fixture.ts";
import type { Rows } from "./app.ts";

const FOOD_LIMIT = "Food limit";
const FUN_LIMIT = "Fun limit";
const RENT_AMOUNT = "Rent amount";
const POWER_AMOUNT = "Power amount";

const saveLimits = (page: Page) =>
  page.getByRole("button", { name: "Save limits" });

const saveBills = (page: Page) =>
  page.getByRole("button", { name: "Save bills" });

const nowAndNext = (householdId: string) =>
  [
    [
      "budget",
      {
        household_id: householdId,
        id: crypto.randomUUID(),
        name: "Now",
        start_date: day(-5),
        end_date: day(5),
      },
    ],
    [
      "budget",
      {
        household_id: householdId,
        id: crypto.randomUUID(),
        name: "Next",
        start_date: day(6),
        end_date: day(30),
      },
    ],
    [
      "transaction",
      {
        kind: "spend",
        household_id: householdId,
        id: crypto.randomUUID(),
        amount: 1000,
        date: day(-5),
      },
    ],
  ] satisfies Rows;

const limitsAndBills = (householdId: string, budgetId: string) => {
  const food = crypto.randomUUID();

  return [
    [
      "budget",
      {
        household_id: householdId,
        id: budgetId,
        start_date: day(-5),
        end_date: day(5),
      },
    ],
    ["category", { household_id: householdId, id: food, name: "Food" }],
    [
      "category",
      { household_id: householdId, id: crypto.randomUUID(), name: "Fun" },
    ],
    ["budget_limit", { budget_id: budgetId, category_id: food, amount: 3000 }],
    [
      "bill",
      {
        household_id: householdId,
        id: crypto.randomUUID(),
        name: "Rent",
        amount: 90_000,
      },
    ],
    [
      "bill",
      {
        household_id: householdId,
        id: crypto.randomUUID(),
        name: "Power",
        amount: 6000,
      },
    ],
  ] satisfies Rows;
};

test.describe("budgets", () => {
  test("a budget can't overlap another, and its dates can be corrected", async ({
    page,
    household,
  }) => {
    await household.insert(nowAndNext(household.id));
    const dialog = page.getByRole("dialog");

    await page.goto("/budgets");
    await page.getByRole("link", { name: "Now" }).click();
    await page.getByRole("button", { name: "Edit budget" }).click();
    await dialog.getByLabel("End").fill(day(6));
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog.getByText("These dates overlap Next.")).toBeVisible();

    await dialog.getByLabel("End").fill(day(5));
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog).toBeHidden();
  });

  test("a budget without its first day loses that day's spend", async ({
    page,
    household,
  }) => {
    await household.insert(nowAndNext(household.id));
    const dialog = page.getByRole("dialog");

    await page.goto("/budgets");
    await page.getByRole("link", { name: "Now" }).click();
    await expect(stat(page, "Spent")).toContainText("10.00");

    await page.getByRole("button", { name: "Edit budget" }).click();
    await dialog.getByLabel("Start").fill(day(-4));
    await dialog.getByLabel("Name").fill("Shorter");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Shorter"
    );
    await expect(stat(page, "Spent")).toContainText("0.00");
    await expect(stat(page, "Spent")).not.toContainText("10.00");
  });

  test("a deleted budget leaves its spends, and its page doesn't miss it", async ({
    page,
    household,
  }) => {
    await household.insert(nowAndNext(household.id));

    await page.goto("/budgets");
    await page.getByRole("link", { name: "Now" }).click();
    await page.getByRole("button", { name: "Delete budget" }).click();
    await page.evaluate(() => {
      new MutationObserver(() => {
        if (document.body.textContent.includes("Budget not found")) {
          console.error("Budget not found");
        }
      }).observe(document.body, { childList: true, subtree: true });
    });
    await confirmDelete(page);
    await expect(page).toHaveURL("/budgets");
    await expect(page.getByRole("link", { name: "Next" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Now" })).toBeHidden();

    await page.getByRole("link", { name: "Transactions" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Transactions" })
    ).toBeVisible();
    await expect(page.getByRole("cell", { name: "€10.00" })).toBeVisible();
  });

  test("a limit shows how far over it a category is, until it's removed", async ({
    page,
    household,
  }) => {
    const householdId = household.id;
    const categoryId = crypto.randomUUID();
    await household.insert([
      [
        "budget",
        {
          household_id: householdId,
          id: crypto.randomUUID(),
          start_date: day(-5),
          end_date: day(20),
        },
      ],
      ["category", { household_id: householdId, id: categoryId, name: "Food" }],
      [
        "transaction",
        {
          kind: "spend",
          household_id: householdId,
          category_id: categoryId,
          id: crypto.randomUUID(),
          amount: 6000,
          date: day(0),
        },
      ],
    ]);
    const limit = page.getByLabel(FOOD_LIMIT);
    const save = saveLimits(page);

    await page.goto("/");
    await page.getByRole("link", { name: "Set limits" }).click();
    await limit.fill("0");
    await expect(
      page.getByText("Limits must be above 0, or empty for no limit")
    ).toBeVisible();
    await expect(save).toBeDisabled();
    await limit.fill("50");
    await save.click();

    await page.getByRole("link", { name: "Overview" }).click();
    await expect(page.getByText("60.00 of 50.00 · 10.00 over")).toBeVisible();

    await page.getByRole("link", { name: "Budgets" }).click();
    await page.getByRole("cell").getByRole("link").click();
    await expect(limit).toHaveValue("50.00");
    await limit.fill("");
    await save.click();
    await page.getByRole("link", { name: "Overview" }).click();
    await expect(page.getByText("No limits yet.")).toBeVisible();
  });

  test("overview calls its card Limits, as the budget's page does", async ({
    page,
    household,
  }) => {
    await household.insert([
      [
        "budget",
        {
          id: crypto.randomUUID(),
          household_id: household.id,
          start_date: day(-1),
          end_date: day(1),
        },
      ],
    ]);
    const card = page.getByRole("main").getByText("Limits", { exact: true });

    await page.goto("/");
    await expect(card).toBeVisible();
    await expect(page.getByRole("main").getByText("Budgets")).toBeHidden();
    await page.getByRole("link", { name: "Set limits" }).click();
    await expect(page).toHaveURL(/\/budgets\/.+/u);
    await expect(card).toBeVisible();
  });

  test("saving limits keeps what someone else saved meanwhile", async ({
    page,
    otherPage,
    household,
    user,
  }) => {
    const budgetId = crypto.randomUUID();
    await household.insert(limitsAndBills(household.id, budgetId));

    const shown = async () => ({
      food: await page.getByLabel(FOOD_LIMIT).inputValue(),
      fun: await page.getByLabel(FUN_LIMIT).inputValue(),
      power: await page.getByLabel(POWER_AMOUNT).inputValue(),
    });

    await page.goto(`/budgets/${budgetId}`);
    await page.getByLabel(FOOD_LIMIT).fill("300");
    await page.getByLabel(FOOD_LIMIT).fill("30");
    await expect(saveLimits(page)).toBeDisabled();

    await signInElsewhere(otherPage, user.email);
    await otherPage.goto(`/budgets/${budgetId}`);
    await otherPage.getByLabel(FOOD_LIMIT).fill("50");
    await saveLimits(otherPage).click();
    await expect(otherPage.getByLabel(FOOD_LIMIT)).toHaveValue("50.00");

    await page.getByLabel(POWER_AMOUNT).fill("70");
    await page.getByLabel(FUN_LIMIT).fill("20");
    await saveLimits(page).click();
    await expect
      .poll(shown)
      .toStrictEqual({ food: "50.00", fun: "20.00", power: "70" });

    await page.reload();
    await expect
      .poll(shown)
      .toStrictEqual({ food: "50.00", fun: "20.00", power: "" });
  });

  test("saving bills keeps what someone else saved meanwhile", async ({
    page,
    otherPage,
    household,
    user,
  }) => {
    const budgetId = crypto.randomUUID();
    await household.insert(limitsAndBills(household.id, budgetId));
    await page.goto(`/budgets/${budgetId}`);

    await signInElsewhere(otherPage, user.email);
    await otherPage.goto(`/budgets/${budgetId}`);
    await otherPage.getByLabel(RENT_AMOUNT).fill("950");
    await saveBills(otherPage).click();
    await expect(otherPage.getByLabel(RENT_AMOUNT)).toHaveValue("950.00");

    await page.getByLabel(POWER_AMOUNT).fill("70");
    await saveBills(page).click();
    await expect(stat(page, "To pay")).toHaveText("1,020.00EUR");

    await page.reload();
    await expect(page.getByLabel(RENT_AMOUNT)).toHaveValue("950.00");
    await expect(page.getByLabel(POWER_AMOUNT)).toHaveValue("70.00");
  });

  test("typing goes on while a bill's amount is saved", async ({
    page,
    household,
  }) => {
    const householdId = household.id;
    const budgetId = crypto.randomUUID();
    await household.insert([
      [
        "budget",
        {
          household_id: householdId,
          id: budgetId,
          start_date: day(-5),
          end_date: day(5),
        },
      ],
      [
        "bill",
        {
          household_id: householdId,
          id: crypto.randomUUID(),
          name: "Power",
          amount: 6000,
        },
      ],
    ]);
    await page.goto(`/budgets/${budgetId}`);
    const power = page.getByLabel(POWER_AMOUNT);
    await power.fill("4");
    await power.press("Enter");
    await power.press(".");
    await expect(stat(page, "To pay")).toHaveText("4.00EUR");
    await power.press("5");
    await expect(power).toHaveValue("4.5");
    await power.press("Enter");
    await expect(stat(page, "To pay")).toHaveText("4.50EUR");
    await power.blur();
    await expect(power).toHaveValue("4.50");
  });
});
