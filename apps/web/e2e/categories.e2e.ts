import { confirmDelete, day, expect, pick, test } from "./app.fixture.ts";
import type { Rows } from "./app.ts";

const tenEuros = (householdId: string, category = {}) =>
  [
    "transaction",
    {
      kind: "spend",
      ...category,
      household_id: householdId,
      id: crypto.randomUUID(),
      amount: 1000,
      date: day(0),
    },
  ] satisfies Rows[number];

const petsAndSpend = (householdId: string) => {
  const categoryId = crypto.randomUUID();

  return [
    ["category", { household_id: householdId, id: categoryId, name: "Pets" }],
    tenEuros(householdId, { category_id: categoryId }),
  ] satisfies Rows;
};

test.describe("categories", () => {
  test("a category can be added and picked for a spend", async ({
    page,
    household,
  }) => {
    await household.insert([tenEuros(household.id)]);
    const dialog = page.getByRole("dialog");

    await page.goto("/categories");
    await page.getByRole("button", { name: "Add category" }).click();
    await dialog.getByLabel("Name").fill("Pets");
    await pick(page, "#14b8a6");
    await pick(page, "dog");
    await dialog.getByRole("button", { name: "Add category" }).click();
    await expect(
      page.getByRole("cell", { name: "Pets", exact: true })
    ).toBeVisible();

    await page.getByRole("link", { name: "Transactions" }).click();
    await page.getByRole("button", { name: "Edit spend" }).click();
    await dialog.getByLabel("Category").click();
    await page.getByRole("option", { name: "Pets" }).click();
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(
      page.getByRole("row").filter({ hasText: "€10.00" })
    ).toContainText("Pets");

    await page.getByRole("link", { name: "Categories" }).click();
    await page.getByRole("button", { name: "Edit Pets" }).click();
    await expect(dialog.getByRole("radio", { name: "#14b8a6" })).toBeChecked();
    await expect(dialog.getByRole("radio", { name: "dog" })).toBeChecked();
  });

  test("a new name shows on the category's spends too", async ({
    page,
    household,
  }) => {
    await household.insert(petsAndSpend(household.id));
    const dialog = page.getByRole("dialog");
    const spend = page.getByRole("row").filter({ hasText: "€10.00" });

    await page.goto("/transactions");
    await expect(spend).toContainText("Pets");

    await page.getByRole("link", { name: "Categories" }).click();
    await page.getByRole("button", { name: "Edit Pets" }).click();
    await dialog.getByLabel("Name").fill("Animals");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(
      page.getByRole("cell", { name: "Animals", exact: true })
    ).toBeVisible();

    await page.getByRole("link", { name: "Transactions" }).click();
    await expect(spend).toContainText("Animals");
  });

  test("a deleted category leaves its spends", async ({ page, household }) => {
    await household.insert(petsAndSpend(household.id));
    const spend = page.getByRole("row").filter({ hasText: "€10.00" });

    await page.goto("/transactions");
    await expect(spend).toContainText("Pets");

    await page.getByRole("link", { name: "Categories" }).click();
    await page.getByRole("button", { name: "Delete Pets" }).click();
    await confirmDelete(page);
    await expect(page.getByText("No categories yet.")).toBeVisible();

    await page.getByRole("link", { name: "Transactions" }).click();
    await expect(spend).toContainText("Uncategorized");
  });
});
