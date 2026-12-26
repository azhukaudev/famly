import { PASSWORD, day, expect, signIn, stat, test } from "./fixtures.ts";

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
  await expect(page.getByRole("heading", { level: 1, name: "Spends" })).toBeVisible();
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

test("saving limits and bills keeps what someone else saved meanwhile", async ({
  page,
  otherPage,
  family,
  user,
}) => {
  const family_id = family.id;
  const period_id = crypto.randomUUID();
  const food = crypto.randomUUID();
  await family.insert([
    ["period", { id: period_id, family_id, start_date: day(-5), end_date: day(5) }],
    ["category", { id: food, family_id, name: "Food" }],
    ["category", { id: crypto.randomUUID(), family_id, name: "Fun" }],
    ["period_limit", { period_id, category_id: food, amount: 3000 }],
    ["bill", { id: crypto.randomUUID(), family_id, name: "Rent", amount: 90_000 }],
    ["bill", { id: crypto.randomUUID(), family_id, name: "Power", amount: 6000 }],
  ]);
  await page.goto(`/periods/${period_id}`);
  // Typed and taken back, so not a change.
  await page.getByLabel("Food limit").fill("300");
  await page.getByLabel("Food limit").fill("30");
  await expect(page.getByRole("button", { name: "Save limits" })).toBeDisabled();

  await otherPage.goto("/sign-in");
  await signIn(otherPage, user.email, PASSWORD);
  await expect(otherPage).toHaveURL("/");
  await otherPage.goto(`/periods/${period_id}`);
  await otherPage.getByLabel("Food limit").fill("50");
  await otherPage.getByRole("button", { name: "Save limits" }).click();
  await expect(otherPage.getByLabel("Food limit")).toHaveValue("50.00");
  await otherPage.getByLabel("Rent amount").fill("950");
  await otherPage.getByRole("button", { name: "Save bills" }).click();
  await expect(otherPage.getByLabel("Rent amount")).toHaveValue("950.00");

  await page.getByLabel("Power amount").fill("70");
  await page.getByLabel("Fun limit").fill("20");
  await page.getByRole("button", { name: "Save limits" }).click();
  // The page now has the other limit too, and still what isn't saved yet.
  await expect(page.getByLabel("Food limit")).toHaveValue("50.00");
  await expect(page.getByLabel("Fun limit")).toHaveValue("20.00");
  await expect(page.getByLabel("Power amount")).toHaveValue("70");
  await page.getByRole("button", { name: "Save bills" }).click();
  await expect(stat(page, "To pay")).toHaveText("1,020.00EUR");

  await page.reload();
  await expect(page.getByLabel("Food limit")).toHaveValue("50.00");
  await expect(page.getByLabel("Fun limit")).toHaveValue("20.00");
  await expect(page.getByLabel("Rent amount")).toHaveValue("950.00");
  await expect(page.getByLabel("Power amount")).toHaveValue("70.00");
});

test("typing goes on while a bill's amount is saved", async ({ page, family }) => {
  const family_id = family.id;
  const period_id = crypto.randomUUID();
  await family.insert([
    ["period", { id: period_id, family_id, start_date: day(-5), end_date: day(5) }],
    ["bill", { id: crypto.randomUUID(), family_id, name: "Power", amount: 6000 }],
  ]);
  await page.goto(`/periods/${period_id}`);
  const power = page.getByLabel("Power amount");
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
