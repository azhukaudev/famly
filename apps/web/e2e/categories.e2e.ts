import { day, expect, pick, test } from "./fixtures.ts";

test("a category can be added, edited and deleted, and its spends stay", async ({
  page,
  family,
}) => {
  const family_id = family.id;
  await family.insert([
    ["spend", { id: crypto.randomUUID(), family_id, amount: 1000, date: day(0) }],
  ]);
  const dialog = page.getByRole("dialog");
  const spend = page.getByRole("row").filter({ hasText: "€10.00" });

  await page.goto("/categories");
  await page.getByRole("button", { name: "Add category" }).click();
  await dialog.getByLabel("Name").fill("Pets");
  await pick(page, "#14b8a6");
  await pick(page, "dog");
  await dialog.getByRole("button", { name: "Add category" }).click();
  await expect(page.getByRole("cell", { name: "Pets", exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Spends" }).click();
  await page.getByRole("button", { name: "Edit spend" }).click();
  await dialog.getByLabel("Category").click();
  await page.getByRole("option", { name: "Pets" }).click();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(spend).toContainText("Pets");

  await page.getByRole("link", { name: "Categories" }).click();
  await page.getByRole("button", { name: "Edit Pets" }).click();
  await expect(dialog.getByRole("radio", { name: "#14b8a6" })).toBeChecked();
  await expect(dialog.getByRole("radio", { name: "dog" })).toBeChecked();
  await dialog.getByLabel("Name").fill("Animals");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("cell", { name: "Animals", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Spends" }).click();
  await expect(spend).toContainText("Animals");

  await page.getByRole("link", { name: "Categories" }).click();
  await page.getByRole("button", { name: "Delete Animals" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("No categories yet.")).toBeVisible();
  await page.getByRole("link", { name: "Spends" }).click();
  await expect(spend).toContainText("Uncategorized");
});
