import { day, expect, stat, test } from "./fixtures.ts";

test("money added by hand shows up on Overview and Analytics", async ({ page, family }) => {
  await family.insert([
    ["category", { id: crypto.randomUUID(), family_id: family.id, name: "Food" }],
  ]);
  const dialog = page.getByRole("dialog");

  await page.goto("/");
  await page.getByRole("button", { name: "Create period" }).click();
  await dialog.getByRole("button", { name: "Create period" }).click();
  await expect(stat(page, "Left")).toContainText("0.00");

  await page.getByRole("link", { name: "Incomes" }).click();
  await page.getByRole("button", { name: "Add income" }).click();
  await dialog.getByLabel("Amount (EUR)").fill("2000");
  await dialog.getByRole("button", { name: "Add income" }).click();
  await expect(page.getByRole("cell", { name: "€2,000.00" })).toBeVisible();

  await page.getByRole("link", { name: "Spends" }).click();
  await page.getByRole("button", { name: "Add spend" }).click();
  await dialog.getByLabel("Amount (EUR)").fill("45,50");
  await dialog.getByLabel("Category").click();
  await page.getByRole("option", { name: "Food" }).click();
  await dialog.getByRole("button", { name: "Add spend" }).click();
  await expect(page.getByRole("cell", { name: "€45.50" })).toBeVisible();

  await page.getByRole("link", { name: "Overview" }).click();
  await expect(stat(page, "Earned")).toContainText("2,000.00");
  await expect(stat(page, "Spent")).toContainText("45.50");
  await expect(stat(page, "Left")).toContainText("1,954.50");

  await page.getByRole("link", { name: "Analytics" }).click();
  await expect(stat(page, "Spent")).toHaveText("€45.50");
  await expect(page.getByRole("listitem").filter({ hasText: "Food" })).toContainText("100%");
});

test("Analytics says when the money runs out", async ({ page, family }) => {
  const family_id = family.id;
  // 100 a day for 10 days leaves 500: gone in 5 more.
  await family.insert([
    ["period", { id: crypto.randomUUID(), family_id, start_date: day(-9), end_date: day(20) }],
    ["income", { id: crypto.randomUUID(), family_id, amount: 150_000, date: day(-9) }],
    ["spend", { id: crypto.randomUUID(), family_id, amount: 100_000, date: day(-9) }],
  ]);

  await page.goto("/analytics");
  const date = new Date(day(5)).toLocaleDateString("en", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
  await expect(stat(page, "Money runs out")).toHaveText(date);
});

test("Analytics can show another period", async ({ page, family }) => {
  const family_id = family.id;
  await family.insert([
    [
      "period",
      { id: crypto.randomUUID(), family_id, name: "Now", start_date: day(-9), end_date: day(20) },
    ],
    ["period", { id: "old", family_id, name: "Before", start_date: day(-39), end_date: day(-10) }],
    ["income", { id: crypto.randomUUID(), family_id, amount: 90_000, date: day(-39) }],
    ["spend", { id: crypto.randomUUID(), family_id, amount: 70_000, date: day(-10) }],
    ["spend", { id: crypto.randomUUID(), family_id, amount: 1000, date: day(0) }],
  ]);
  const picker = page.getByRole("combobox", { name: "Period" });

  await page.goto("/analytics");
  await expect(picker).toHaveText("Now");
  await expect(stat(page, "Spent")).toHaveText("€10.00");

  await picker.click();
  await page.getByRole("option", { name: "Before" }).click();
  await expect(stat(page, "Spent")).toHaveText("€700.00");
  await expect(page.locator("dl > div").nth(1)).toHaveText(/^Left on .*€200\.00$/);
  await expect(page).toHaveURL("/analytics?period=old");

  // The choice is in the address, so it stays after a reload. The current period needs none.
  await page.reload();
  await expect(picker).toHaveText("Before");
  await picker.click();
  await page.getByRole("option", { name: "Now" }).click();
  await expect(stat(page, "Spent")).toHaveText("€10.00");
  await expect(page).toHaveURL("/analytics");
});

test("paying a bill moves its money from To pay to Spent", async ({ page, family }) => {
  const family_id = family.id;
  await family.insert([
    ["period", { id: crypto.randomUUID(), family_id, start_date: day(-5), end_date: day(20) }],
    ["income", { id: crypto.randomUUID(), family_id, amount: 200_000, date: day(0) }],
    ["bill", { id: crypto.randomUUID(), family_id, name: "Rent", amount: 90_000 }],
  ]);

  await page.goto("/");
  await expect(stat(page, "To pay")).toContainText("900.00");
  await expect(stat(page, "Left")).toContainText("1,100.00");

  await page.getByRole("button", { name: "Mark Rent paid" }).click();
  await expect(stat(page, "Spent")).toContainText("900.00");
  await expect(stat(page, "To pay")).toContainText("0.00");
  await expect(stat(page, "Left")).toContainText("1,100.00");
});

test("a spend can be edited and deleted", async ({ page, family }) => {
  await family.insert([
    [
      "spend",
      { id: crypto.randomUUID(), family_id: family.id, amount: 1000, date: day(0), note: "Lunch" },
    ],
  ]);

  await page.goto("/spends");
  await page.getByRole("button", { name: "Edit spend" }).click();
  await page.getByRole("dialog").getByLabel("Amount (EUR)").fill("12.34");
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("cell", { name: "€12.34" })).toBeVisible();

  await page.getByRole("button", { name: "Delete spend" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("No spends yet.")).toBeVisible();
});

test("an amount is typed with a thousands separator", async ({ page, family }) => {
  await family.insert([
    ["category", { id: crypto.randomUUID(), family_id: family.id, name: "Food" }],
    [
      "period",
      { id: crypto.randomUUID(), family_id: family.id, start_date: day(-5), end_date: day(5) },
    ],
  ]);
  await page.goto("/spends");
  await page.getByRole("button", { name: "Add spend" }).click();
  const dialog = page.getByRole("dialog");
  const amount = dialog.getByLabel("Amount (EUR)");
  await amount.pressSequentially("1,234");
  await dialog.getByRole("button", { name: "Add spend" }).click();
  await expect(dialog.getByText("Enter 1234 or 1.23", { exact: true })).toBeVisible();
  await amount.click();
  await page.keyboard.type(".56");
  await dialog.getByRole("button", { name: "Add spend" }).click();
  await expect(page.getByRole("cell", { name: "€1,234.56" })).toBeVisible();

  await page.getByRole("link", { name: "Overview" }).click();
  await page.getByRole("link", { name: "Set limits" }).click();
  const limit = page.getByLabel("Food limit");
  await limit.pressSequentially("2,000");
  await expect(page.getByText("Enter 2000 or 2.00", { exact: true })).toBeVisible();
  await page.keyboard.type(".00");
  await expect(page.getByText("€2,000.00 left")).toBeVisible();
});

test("an income can be edited and deleted", async ({ page, family }) => {
  await family.insert([
    ["income", { id: crypto.randomUUID(), family_id: family.id, amount: 100_000, date: day(0) }],
  ]);
  const dialog = page.getByRole("dialog");

  await page.goto("/incomes");
  await page.getByRole("button", { name: "Edit income" }).click();
  await dialog.getByLabel("Amount (EUR)").fill("1500");
  await dialog.getByLabel("Note").fill("Salary");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("row").filter({ hasText: "Salary" })).toContainText("€1,500.00");

  await page.getByRole("button", { name: "Delete income" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("No incomes yet.")).toBeVisible();
});

test("long lists show 50 at a time", async ({ page, family }) => {
  const rows = Array.from({ length: 120 }, (_, index) => ({
    id: crypto.randomUUID(),
    family_id: family.id,
    amount: 100 + index,
    // Three a day, so a page ends in the middle of one.
    date: day(-Math.floor(index / 3)),
    note: `Number ${index}`,
  }));
  await family.insert([
    ...rows.map((row) => ["spend", row] as const),
    ...rows.map((row) => ["income", row] as const),
  ]);
  const more = page.getByRole("button", { name: "Show more" });
  const numbers = page.getByRole("cell", { name: /^Number / });

  for (const path of ["/spends", "/incomes"]) {
    await page.goto(path);
    await expect(numbers).toHaveCount(50);
    await more.click();
    await expect(numbers).toHaveCount(100);
    await more.click();
    await expect(numbers).toHaveCount(120);
    await expect(more).toBeHidden();
    expect(new Set(await numbers.allTextContents()).size).toBe(120);
  }

  // A change on a later page keeps all pages open.
  await page.getByRole("button", { name: "Delete income" }).last().click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(numbers).toHaveCount(119);

  await page.goto(`/spends?date=${day(-1)}`);
  await expect(numbers).toHaveCount(3);
  await expect(more).toBeHidden();
  await page.getByRole("link", { name: "show all spends" }).click();
  await expect(numbers).toHaveCount(50);
});

test("the next page can be tried again after it failed", async ({ page, family }) => {
  await family.insert(
    Array.from({ length: 51 }, () => [
      "spend",
      { id: crypto.randomUUID(), family_id: family.id, amount: 100, date: day(0) },
    ]),
  );
  const rows = page.getByRole("button", { name: "Edit spend" });
  const more = page.getByRole("button", { name: "Show more" });

  await page.goto("/spends");
  await expect(rows).toHaveCount(50);
  await page.route("**/_serverFn/**", (route) => route.abort());
  await more.click();
  // It tries a few more times by itself first.
  await expect(page.getByRole("alert")).toBeVisible({ timeout: 15_000 });
  await expect(rows).toHaveCount(50);

  await page.unroute("**/_serverFn/**");
  await more.click();
  await expect(rows).toHaveCount(51);
  await expect(page.getByRole("alert")).toBeHidden();
});
