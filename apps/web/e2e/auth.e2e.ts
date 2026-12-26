import { expect, PASSWORD, signIn, test } from "./fixtures.ts";

test("a new person signs up, creates a family, signs out and back in", async ({ page }) => {
  const email = `${crypto.randomUUID()}@example.com`;

  await page.goto("/sign-up");
  await page.getByLabel("Name").fill("Alex");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("main").locator('button[type="submit"]').click();

  await expect(page).toHaveURL("/onboarding");
  await page.getByLabel("Family name").fill("The Foxes");
  await page.getByRole("button", { name: "Create family" }).click();

  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  await expect(page.getByRole("link", { name: "The Foxes" })).toBeVisible();

  await page.getByRole("button", { name: "Alex" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/sign-in");

  await signIn(page, email, PASSWORD);
  await expect(page).toHaveURL("/");
});

test("a wrong password doesn't sign in", async ({ page, user, context }) => {
  await context.clearCookies();
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password").fill("not the password");
  await page.keyboard.press("Enter");

  await expect(page.getByText("Invalid email or password")).toBeVisible();
  await expect(page).toHaveURL("/sign-in");
  // Ready to type it again.
  await expect(page.getByLabel("Password")).toBeFocused();
});

test("signed-out visitors are sent to sign in", async ({ page }) => {
  await page.goto("/spends");
  await expect(page).toHaveURL("/sign-in");
});
