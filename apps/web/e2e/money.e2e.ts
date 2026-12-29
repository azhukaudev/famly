import type { Locator, Page } from "@playwright/test";

import { confirmDelete, day, expect, pick, stat, test } from "./app.fixture.ts";
import type { Rows } from "./app.ts";

const RETRIES_MS = 15_000;

const ANALYTICS = "/analytics";

const TRANSACTIONS = "/transactions";

const amountIn = (dialog: Locator) => dialog.getByLabel("Amount (EUR)");

const createPeriod = async (page: Page) => {
  const name = "Create period";
  await page.goto("/");
  await page.getByRole("button", { name }).click();
  await page.getByRole("dialog").getByRole("button", { name }).click();
};

const openAddDialog = async (page: Page) => {
  await page.getByRole("button", { name: "Add transaction" }).click();

  return page.getByRole("dialog", { name: "Add transaction" });
};

const addFoodSpend = async (page: Page, amount: string) => {
  const dialog = await openAddDialog(page);
  await amountIn(dialog).fill(amount);
  await dialog.getByLabel("Category").click();
  await page.getByRole("option", { name: "Food" }).click();
  await dialog.getByRole("button", { name: "Add spend" }).click();
};

const foodCategory = (householdId: string) =>
  [
    "category",
    { id: crypto.randomUUID(), household_id: householdId, name: "Food" },
  ] satisfies Rows[number];

const nowAndBefore = (householdId: string, beforeId: string) =>
  [
    [
      "period",
      {
        household_id: householdId,
        id: crypto.randomUUID(),
        name: "Now",
        start_date: day(-9),
        end_date: day(20),
      },
    ],
    [
      "period",
      {
        household_id: householdId,
        id: beforeId,
        name: "Before",
        start_date: day(-39),
        end_date: day(-10),
      },
    ],
    [
      "transaction",
      {
        kind: "income",
        household_id: householdId,
        id: crypto.randomUUID(),
        amount: 90_000,
        date: day(-39),
      },
    ],
    [
      "transaction",
      {
        kind: "spend",
        household_id: householdId,
        id: crypto.randomUUID(),
        amount: 70_000,
        date: day(-10),
      },
    ],
    [
      "transaction",
      {
        kind: "spend",
        household_id: householdId,
        id: crypto.randomUUID(),
        amount: 1000,
        date: day(0),
      },
    ],
  ] satisfies Rows;

const longList = (kind: "spend" | "income", householdId: string) =>
  Array.from(
    { length: 120 },
    (_, index) =>
      [
        "transaction",
        {
          kind,
          id: crypto.randomUUID(),
          household_id: householdId,
          amount: 100 + index,
          date: day(-Math.floor(index / 3)),
          note: `Number ${index}`,
        },
      ] satisfies Rows[number]
  );

const numbersOn = (page: Page) => page.getByRole("cell", { name: /^Number /u });

const showMore = (page: Page) =>
  page.getByRole("button", { name: "Show more" });

test.describe("transactions", () => {
  test("the first period can be created from Overview", async ({
    page,
    household: _,
  }) => {
    await createPeriod(page);
    await expect(stat(page, "Left")).toContainText("0.00");
  });

  test("money added by hand shows up on Overview", async ({
    page,
    household,
  }) => {
    await household.insert([foodCategory(household.id)]);
    await createPeriod(page);

    await page.getByRole("link", { name: "Transactions" }).click();
    const dialog = await openAddDialog(page);
    await pick(page, "Income");
    await amountIn(dialog).fill("2000");
    await dialog.getByRole("button", { name: "Add income" }).click();
    await expect(page.getByRole("cell", { name: "+€2,000.00" })).toBeVisible();

    await addFoodSpend(page, "45,50");
    await expect(page.getByRole("cell", { name: "€45.50" })).toBeVisible();

    await page.getByRole("link", { name: "Overview" }).click();
    await expect(stat(page, "Earned")).toContainText("2,000.00");
    await expect(stat(page, "Spent")).toContainText("45.50");
    await expect(stat(page, "Left")).toContainText("1,954.50");
  });

  test("money added by hand shows up on Analytics", async ({
    page,
    household,
  }) => {
    await household.insert([
      foodCategory(household.id),
      [
        "period",
        {
          household_id: household.id,
          id: crypto.randomUUID(),
          start_date: day(-5),
          end_date: day(20),
        },
      ],
    ]);

    await page.goto(ANALYTICS);
    await expect(stat(page, "Spent")).toHaveText("€0.00");

    await page.getByRole("link", { name: "Transactions" }).click();
    await addFoodSpend(page, "45,50");
    await page.getByRole("link", { name: "Analytics" }).click();
    await expect(stat(page, "Spent")).toHaveText("€45.50");
    await expect(
      page.getByRole("listitem").filter({ hasText: "Food" })
    ).toContainText("100%");
  });

  test("the page stays on screen until Analytics is ready", async ({
    page,
    household,
  }) => {
    await household.insert([
      [
        "transaction",
        {
          kind: "spend",
          household_id: household.id,
          id: crypto.randomUUID(),
          amount: 5000,
          date: day(0),
        },
      ],
      [
        "period",
        {
          household_id: household.id,
          id: crypto.randomUUID(),
          start_date: day(-5),
          end_date: day(20),
        },
      ],
    ]);

    await page.goto(TRANSACTIONS);

    const screen = await page.evaluateHandle(() => {
      const seen = { frames: 0, blankFrames: 0 };

      const look = () => {
        const main = document.querySelector("main");
        seen.frames += 1;
        seen.blankFrames += main?.checkVisibility() === true ? 0 : 1;
        requestAnimationFrame(look);
      };

      look();

      return seen;
    });

    await page.getByRole("link", { name: "Analytics" }).click();
    await expect(stat(page, "Spent")).toHaveText("€50.00");

    const { frames, blankFrames } = await screen.jsonValue();
    expect(frames).toBeGreaterThan(1);
    expect(blankFrames).toBe(0);
  });

  test("analytics says when the money runs out", async ({
    page,
    household,
  }) => {
    const householdId = household.id;
    await household.insert([
      [
        "period",
        {
          household_id: householdId,
          id: crypto.randomUUID(),
          start_date: day(-9),
          end_date: day(20),
        },
      ],
      [
        "transaction",
        {
          kind: "income",
          household_id: householdId,
          id: crypto.randomUUID(),
          amount: 150_000,
          date: day(-9),
        },
      ],
      [
        "transaction",
        {
          kind: "spend",
          household_id: householdId,
          id: crypto.randomUUID(),
          amount: 100_000,
          date: day(-9),
        },
      ],
    ]);

    await page.goto(ANALYTICS);

    const date = new Date(day(5)).toLocaleDateString("en", {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });

    await expect(stat(page, "Money runs out")).toHaveText(date);
  });

  test("analytics can show another period", async ({ page, household }) => {
    const beforeId = crypto.randomUUID();
    await household.insert(nowAndBefore(household.id, beforeId));
    const picker = page.getByRole("combobox", { name: "Period" });

    await page.goto(ANALYTICS);
    await expect(picker).toHaveText("Now");
    await expect(stat(page, "Spent")).toHaveText("€10.00");

    await picker.click();
    await page.getByRole("option", { name: "Before" }).click();
    await expect(stat(page, "Spent")).toHaveText("€700.00");
    await expect(stat(page, /^Left on /u)).toHaveText("€200.00");
    await expect(page).toHaveURL(`${ANALYTICS}?period=${beforeId}`);
  });

  test("the address keeps the chosen period, and needs none for the current one", async ({
    page,
    household,
  }) => {
    const beforeId = crypto.randomUUID();
    await household.insert(nowAndBefore(household.id, beforeId));
    const picker = page.getByRole("combobox", { name: "Period" });

    await page.goto(`${ANALYTICS}?period=${beforeId}`);
    await expect(picker).toHaveText("Before");

    await picker.click();
    await page.getByRole("option", { name: "Now" }).click();
    await expect(stat(page, "Spent")).toHaveText("€10.00");
    await expect(page).toHaveURL(ANALYTICS);
  });

  test("paying a bill moves its money from To pay to Spent", async ({
    page,
    household,
  }) => {
    const householdId = household.id;
    await household.insert([
      [
        "period",
        {
          household_id: householdId,
          id: crypto.randomUUID(),
          start_date: day(-5),
          end_date: day(20),
        },
      ],
      [
        "transaction",
        {
          kind: "income",
          household_id: householdId,
          id: crypto.randomUUID(),
          amount: 200_000,
          date: day(0),
        },
      ],
      [
        "bill",
        {
          household_id: householdId,
          id: crypto.randomUUID(),
          name: "Rent",
          amount: 90_000,
        },
      ],
    ]);

    await page.goto("/");
    await expect(stat(page, "To pay")).toContainText("900.00");
    await expect(stat(page, "Left")).toContainText("1,100.00");

    await page.getByRole("button", { name: "Mark Rent paid" }).click();
    await expect(stat(page, "Spent")).toContainText("900.00");
    await expect(stat(page, "To pay")).toContainText("0.00");
    await expect(stat(page, "Left")).toContainText("1,100.00");
  });

  test("a spend can be edited and deleted", async ({ page, household }) => {
    await household.insert([
      [
        "transaction",
        {
          kind: "spend",
          id: crypto.randomUUID(),
          household_id: household.id,
          amount: 1000,
          date: day(0),
          note: "Lunch",
        },
      ],
    ]);

    await page.goto(TRANSACTIONS);
    await page.getByRole("button", { name: "Edit spend" }).click();
    await amountIn(page.getByRole("dialog")).fill("12.34");
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Save" })
      .click();
    await expect(page.getByRole("cell", { name: "€12.34" })).toBeVisible();

    await page.getByRole("button", { name: "Delete spend" }).click();
    await confirmDelete(page);
    await expect(page.getByText("No transactions yet.")).toBeVisible();
  });

  test("an amount is typed with a thousands separator", async ({
    page,
    household,
  }) => {
    await household.insert([
      foodCategory(household.id),
      [
        "period",
        {
          id: crypto.randomUUID(),
          household_id: household.id,
          start_date: day(-5),
          end_date: day(5),
        },
      ],
    ]);
    await page.goto(TRANSACTIONS);
    const dialog = await openAddDialog(page);
    const amount = amountIn(dialog);
    await amount.pressSequentially("1,234");
    await dialog.getByRole("button", { name: "Add spend" }).click();
    await expect(
      dialog.getByText("Enter 1234 or 1.23", { exact: true })
    ).toBeVisible();
    await amount.click();
    await page.keyboard.type(".56");
    await dialog.getByRole("button", { name: "Add spend" }).click();
    await expect(page.getByRole("cell", { name: "€1,234.56" })).toBeVisible();

    await page.getByRole("link", { name: "Overview" }).click();
    await page.getByRole("link", { name: "Set limits" }).click();
    const limit = page.getByLabel("Food limit");
    await limit.pressSequentially("2,000");
    await expect(
      page.getByText("Enter 2000 or 2.00", { exact: true })
    ).toBeVisible();
    await page.keyboard.type(".00");
    await expect(page.getByText("€2,000.00 left")).toBeVisible();
  });

  test("an income can be edited and deleted", async ({ page, household }) => {
    await household.insert([
      [
        "transaction",
        {
          kind: "income",
          id: crypto.randomUUID(),
          household_id: household.id,
          amount: 100_000,
          date: day(0),
        },
      ],
    ]);
    const dialog = page.getByRole("dialog");

    await page.goto(TRANSACTIONS);
    await page.getByRole("button", { name: "Edit income" }).click();
    await amountIn(dialog).fill("1500");
    await dialog.getByLabel("Note").fill("Salary");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(
      page.getByRole("row").filter({ hasText: "Salary" })
    ).toContainText("€1,500.00");

    await page.getByRole("button", { name: "Delete income" }).click();
    await confirmDelete(page);
    await expect(page.getByText("No transactions yet.")).toBeVisible();
  });

  for (const { title, path, kind } of [
    {
      title: "spends show 50 at a time",
      path: "/transactions?kind=spend",
      kind: "spend",
    },
    {
      title: "incomes show 50 at a time",
      path: "/transactions?kind=income",
      kind: "income",
    },
  ] as const) {
    test(title, async ({ page, household }) => {
      await household.insert(longList(kind, household.id));
      const numbers = numbersOn(page);

      await page.goto(path);
      await expect(numbers).toHaveCount(50);
      await showMore(page).click();
      await expect(numbers).toHaveCount(100);
      await showMore(page).click();
      await expect(numbers).toHaveCount(120);
      await expect(showMore(page)).toBeHidden();
      expect(new Set(await numbers.allTextContents()).size).toBe(120);
    });
  }

  test("a change on a later page keeps all pages open", async ({
    page,
    household,
  }) => {
    await household.insert(longList("income", household.id));
    const numbers = numbersOn(page);

    await page.goto(TRANSACTIONS);
    await showMore(page).click();
    await showMore(page).click();
    await expect(numbers).toHaveCount(120);
    await page
      .getByRole("row")
      .filter({ hasText: "Number 119" })
      .getByRole("button", { name: "Delete income" })
      .click();
    await confirmDelete(page);
    await expect(numbers).toHaveCount(119);
  });

  test("the spends of one day can be opened up to all of them", async ({
    page,
    household,
  }) => {
    await household.insert(longList("spend", household.id));
    const numbers = numbersOn(page);

    await page.goto(`/transactions?kind=spend&date=${day(-1)}`);
    await expect(numbers).toHaveCount(3);
    await expect(showMore(page)).toBeHidden();
    await page.getByRole("link", { name: "show all spends" }).click();
    await expect(numbers).toHaveCount(50);
  });

  test("the next page can be tried again after it failed", async ({
    page,
    household,
  }) => {
    await household.insert(
      Array.from({ length: 51 }, () => [
        "transaction",
        {
          kind: "spend",
          id: crypto.randomUUID(),
          household_id: household.id,
          amount: 100,
          date: day(0),
        },
      ])
    );
    const rows = page.getByRole("button", { name: "Edit spend" });
    const more = showMore(page);

    await page.goto(TRANSACTIONS);
    await expect(rows).toHaveCount(50);
    await page.route("**/_serverFn/**", async (route) => {
      await route.abort();
    });
    await more.click();
    await expect(page.getByRole("alert")).toBeVisible({
      timeout: RETRIES_MS,
    });
    await expect(rows).toHaveCount(50);

    await page.unroute("**/_serverFn/**");
    await more.click();
    await expect(rows).toHaveCount(51);
    await expect(page.getByRole("alert")).toBeHidden();
  });

  test.describe("in a German browser", () => {
    test.use({ locale: "de-DE" });

    test("amounts and dates look as the server wrote them", async ({
      page,
      household,
    }) => {
      await household.insert(nowAndBefore(household.id, crypto.randomUUID()));

      await page.goto(TRANSACTIONS);
      await expect(page.getByRole("cell", { name: "€700.00" })).toBeVisible();
    });
  });
});
