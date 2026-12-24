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
