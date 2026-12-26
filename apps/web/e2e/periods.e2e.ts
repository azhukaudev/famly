import { day, expect, stat, test } from "./fixtures.ts";

test("a period can be edited and deleted, but not overlap another", async ({ page, family }) => {
  const family_id = family.id;
  await family.insert([
    [
      "period",
      { id: crypto.randomUUID(), family_id, name: "Now", start_date: day(-5), end_date: day(5) },
    ],
    [
      "period",
      { id: crypto.randomUUID(), family_id, name: "Next", start_date: day(6), end_date: day(30) },
    ],
    ["spend", { id: crypto.randomUUID(), family_id, amount: 1000, date: day(-5) }],
  ]);
  const dialog = page.getByRole("dialog");

  await page.goto("/periods");
  await page.getByRole("link", { name: "Now" }).click();
  await expect(stat(page, "Spent")).toContainText("10.00");

  await page.getByRole("button", { name: "Edit period" }).click();
  await dialog.getByLabel("End").fill(day(6));
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByText("These dates overlap Next.")).toBeVisible();

  // Without its first day, the period loses that day's spend.
  await dialog.getByLabel("End").fill(day(5));
  await dialog.getByLabel("Start").fill(day(-4));
  await dialog.getByLabel("Name").fill("Shorter");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Shorter");
  await expect(stat(page, "Spent")).toContainText("0.00");
  await expect(stat(page, "Spent")).not.toContainText("10.00");

  await page.getByRole("button", { name: "Delete period" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(page).toHaveURL("/periods");
  await expect(page.getByRole("link", { name: "Next" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Shorter" })).toBeHidden();

  await page.getByRole("link", { name: "Spends" }).click();
  await expect(page.getByRole("cell", { name: "€10.00" })).toBeVisible();
});

test("a limit shows how far over it a category is, until it's removed", async ({
  page,
  family,
}) => {
  const family_id = family.id;
  const category_id = crypto.randomUUID();
  await family.insert([
    ["period", { id: crypto.randomUUID(), family_id, start_date: day(-5), end_date: day(20) }],
    ["category", { id: category_id, family_id, name: "Food" }],
    ["spend", { id: crypto.randomUUID(), family_id, category_id, amount: 6000, date: day(0) }],
  ]);
  const limit = page.getByLabel("Food limit");
  const save = page.getByRole("button", { name: "Save limits" });

  await page.goto("/");
  await page.getByRole("link", { name: "Set limits" }).click();
  await limit.fill("0");
  await expect(page.getByText("Limits must be above 0, or empty for no limit")).toBeVisible();
  await expect(save).toBeDisabled();
  await limit.fill("50");
  await save.click();

  await page.getByRole("link", { name: "Overview" }).click();
  await expect(page.getByText("60.00 of 50.00 · 10.00 over")).toBeVisible();

  await page.getByRole("link", { name: "Periods" }).click();
  await page.getByRole("cell").getByRole("link").click();
  await expect(limit).toHaveValue("50.00");
  await limit.fill("");
  await save.click();
  await page.getByRole("link", { name: "Overview" }).click();
  await expect(page.getByText("No limits yet.")).toBeVisible();
});

test("a window half as wide as a screen still shows every column", async ({ page, family }) => {
  const family_id = family.id;
  await page.setViewportSize({ width: 960, height: 700 });
  await family.insert([
    [
      "period",
      { id: crypto.randomUUID(), family_id, name: "June", start_date: day(-5), end_date: day(5) },
    ],
    ["bill", { id: crypto.randomUUID(), family_id, name: "Rent", amount: 90_000 }],
    ["income", { id: crypto.randomUUID(), family_id, amount: 440_000, date: day(-5) }],
    ["spend", { id: crypto.randomUUID(), family_id, amount: 334_220, date: day(-5) }],
  ]);
  await page.goto("/periods");
  for (const column of ["Name", "Dates", "Earned", "Spent", "To pay", "Left"]) {
    const header = page.getByRole("columnheader", { name: column, exact: true });
    await expect(header).toBeInViewport({ ratio: 1 });
  }
});
