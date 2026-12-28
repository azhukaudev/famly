import { expect, expectLimit, PASSWORD, signIn, test } from "./fixtures.ts";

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
  await signIn(page, user.email, "not the password");

  await expect(page.getByText("Invalid email or password")).toBeVisible();
  await expect(page).toHaveURL("/sign-in");
});

const tooMany = {
  tries: 3,
  seconds: 10,
  refusal: "Too many requests. Please try again later.",
} as const;

test("guessing a password has to wait, but only for the address that guesses", async ({
  page,
  otherPage,
  user,
  context,
}) => {
  await context.clearCookies();
  await page.goto("/sign-in");
  await otherPage.goto("/sign-in");
  await expectLimit(page, {
    ...tooMany,
    attempt: () => signIn(page, user.email, "not the password"),
    whileRefused: async () => {
      await signIn(otherPage, user.email, PASSWORD);
      await expect(otherPage).toHaveURL("/onboarding");
    },
  });
});

test("signing up again and again has to wait", async ({ user, otherPage: page }) => {
  await page.goto("/sign-up");
  await page.getByLabel("Name").fill("Alex");
  // Taken, so the page stays open.
  await expectLimit(page, { ...tooMany, attempt: () => signIn(page, user.email, PASSWORD) });
});

test("guessing the current password has to wait", async ({ page, family: _ }) => {
  await page.goto("/profile");
  await page.getByLabel("New password").fill("battery staple");
  await expectLimit(page, {
    ...tooMany,
    attempt: async () => {
      await page.getByLabel("Current password").fill("not the password");
      await page.getByRole("button", { name: "Change password" }).click();
    },
  });
});

test("signed-out visitors are sent to sign in", async ({ page }) => {
  await page.goto("/spends");
  await expect(page).toHaveURL("/sign-in");
});
