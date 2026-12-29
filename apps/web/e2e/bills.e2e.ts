import { confirmDelete, day, expect, stat, test } from "./app.fixture.ts";

test.describe("bills", () => {
  test("a bill can be added and edited", async ({ page, household }) => {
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
        "category",
        { household_id: householdId, id: crypto.randomUUID(), name: "Home" },
      ],
    ]);
    const dialog = page.getByRole("dialog");

    await page.goto("/bills");
    await page.getByRole("button", { name: "Add bill" }).click();
    await dialog.getByLabel("Name").fill("Rent");
    await dialog.getByLabel("Amount (EUR)").fill("900");
    await dialog.getByLabel("Category").click();
    await page.getByRole("option", { name: "Home" }).click();
    await dialog.getByRole("button", { name: "Add bill" }).click();
    const row = page.getByRole("row").filter({ hasText: "Rent" });
    await expect(row).toContainText("Home");
    await expect(row).toContainText("€900.00");

    await page.getByRole("button", { name: "Edit Rent" }).click();
    await dialog.getByLabel("Amount (EUR)").fill("950");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(row).toContainText("€950.00");
    await page.getByRole("link", { name: "Overview" }).click();
    await expect(stat(page, "To pay")).toContainText("950.00");
  });

  test("a deleted bill is gone from To pay too", async ({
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
        "bill",
        {
          household_id: householdId,
          id: crypto.randomUUID(),
          name: "Rent",
          amount: 95_000,
        },
      ],
    ]);

    await page.goto("/");
    await expect(stat(page, "To pay")).toContainText("950.00");

    await page.getByRole("link", { name: "Bills" }).click();
    await page.getByRole("button", { name: "Delete Rent" }).click();
    await confirmDelete(page);
    await expect(page.getByText("No bills yet.")).toBeVisible();

    await page.getByRole("link", { name: "Overview" }).click();
    await expect(stat(page, "Left")).toBeVisible();
    await expect(stat(page, "To pay")).toBeHidden();
  });

  test("one period can have its own amount for a bill", async ({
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
          name: "Now",
          start_date: day(-5),
          end_date: day(5),
        },
      ],
      [
        "period",
        {
          household_id: householdId,
          id: crypto.randomUUID(),
          name: "Next",
          start_date: day(6),
          end_date: day(30),
        },
      ],
      [
        "bill",
        {
          household_id: householdId,
          id: crypto.randomUUID(),
          name: "Power",
          amount: 8000,
        },
      ],
    ]);
    const amount = page.getByLabel("Power amount");
    const save = page.getByRole("button", { name: "Save bills" });

    await page.goto("/periods");
    await page.getByRole("link", { name: "Now" }).click();
    await amount.fill("120");
    await save.click();
    await expect(stat(page, "To pay")).toContainText("120.00");

    await page.getByRole("link", { name: "Periods" }).click();
    await expect(
      page.getByRole("row").filter({ hasText: "Now" })
    ).toContainText("€120.00");
    await expect(
      page.getByRole("row").filter({ hasText: "Next" })
    ).toContainText("€80.00");

    await page.getByRole("link", { name: "Now" }).click();
    await amount.fill("");
    await save.click();
    await expect(stat(page, "To pay")).toContainText("80.00");
  });
});
