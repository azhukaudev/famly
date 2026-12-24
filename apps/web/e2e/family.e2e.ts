import { day, expect, pick, signUp, test } from "./fixtures.ts";

test("a second person joins with the code, and both see the same money", async ({
  page,
  family,
  otherPage,
}) => {
  await family.insert([
    ["income", { id: crypto.randomUUID(), family_id: family.id, amount: 200_000, date: day(0) }],
  ]);
  await page.goto("/family");
  const code = await page.getByRole("button", { name: "Copy invite code" }).textContent();

  await signUp(otherPage.context(), "Robin");
  await otherPage.goto("/onboarding");
  // Real codes in these tests are hexadecimal, so nobody has this one.
  await otherPage.getByLabel("Invite code").fill("WRONGONE");
  await otherPage.getByRole("button", { name: "Join family" }).click();
  await expect(otherPage.getByText("No family has this invite code.")).toBeVisible();

  await otherPage.getByLabel("Invite code").fill(code ?? "");
  await otherPage.getByRole("button", { name: "Join family" }).click();
  await expect(otherPage).toHaveURL("/");

  await otherPage.getByRole("link", { name: "Incomes" }).click();
  await expect(otherPage.getByRole("cell", { name: "€2,000.00" })).toBeVisible();

  await otherPage.getByRole("link", { name: "Spends" }).click();
  await otherPage.getByRole("button", { name: "Add spend" }).click();
  const dialog = otherPage.getByRole("dialog");
  await dialog.getByLabel("Amount (EUR)").fill("12.34");
  await dialog.getByRole("button", { name: "Add spend" }).click();
  await expect(otherPage.getByRole("cell", { name: "€12.34" })).toBeVisible();

  await page.goto("/spends");
  await expect(page.getByRole("row").filter({ hasText: "€12.34" })).toContainText("Robin");
  await page.goto("/family");
  await expect(page.getByRole("listitem").filter({ hasText: "Robin" })).toBeVisible();
});

test("a family can be renamed and get a new look", async ({ page, family: _ }) => {
  await page.goto("/family");
  await page.getByLabel("Name", { exact: true }).fill("The Foxes");
  await pick(page, "#f97316");
  await pick(page, "rocket");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("link", { name: "The Foxes" })).toBeVisible();

  await page.goto("/family");
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue("The Foxes");
  await expect(page.getByRole("radio", { name: "#f97316" })).toBeChecked();
  await expect(page.getByRole("radio", { name: "rocket" })).toBeChecked();
});

test("a family can't lose its name", async ({ page, family: _ }) => {
  await page.goto("/family");
  await page.getByLabel("Name", { exact: true }).fill(" ");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText("Enter a family name");

  await page.getByLabel("Name", { exact: true }).fill("The Foxes");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("link", { name: "The Foxes" })).toBeVisible();
  await expect(page.getByRole("alert")).toBeHidden();
});
