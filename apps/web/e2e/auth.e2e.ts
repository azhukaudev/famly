import type { Page } from "@playwright/test";

import {
  expect,
  householdMenu,
  PASSWORD,
  signIn,
  test,
  tryTooOften,
  WRONG_PASSWORD,
} from "./app.fixture.ts";

const signUpAsAlex = async (page: Page, email: string) => {
  await page.goto("/sign-up");
  await page.getByLabel("Name").fill("Alex");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
};

const createFoxes = async (page: Page) => {
  await page.getByLabel("Household name").fill("The Foxes");
  await page.getByRole("button", { name: "Create household" }).click();
};

test.describe("signing up and in", () => {
  test("a new person signs up and creates a household", async ({ page }) => {
    await signUpAsAlex(page, `${crypto.randomUUID()}@example.com`);
    await expect(page).toHaveURL("/onboarding");

    await createFoxes(page);
    await expect(page).toHaveURL("/");
    await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
    await expect(householdMenu(page)).toHaveText("The Foxes");
  });

  test("a person signs out, and back in with the password from the sign-up", async ({
    page,
  }) => {
    const email = `${crypto.randomUUID()}@example.com`;
    await signUpAsAlex(page, email);
    await createFoxes(page);

    await page.getByRole("button", { name: "Alex" }).click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await expect(page).toHaveURL("/sign-in");

    await signIn(page, email, PASSWORD);
    await expect(page).toHaveURL("/");
  });

  test("a wrong password doesn't sign in", async ({ page, user, context }) => {
    await context.clearCookies();
    await page.goto("/sign-in");
    await signIn(page, user.email, WRONG_PASSWORD);

    await expect(page.getByText("Invalid email or password")).toBeVisible();
    await expect(page).toHaveURL("/sign-in");
  });

  const tooMany = {
    tries: 3,
    refusal: "Too many requests. Please try again later.",
  };

  const threePerTenSeconds = {
    refused: [false, false, false, true],
    refusedLater: false,
  };

  test("guessing a password has to wait, but only for the address that guesses", async ({
    page,
    otherPage,
    user,
    context,
  }) => {
    await context.clearCookies();
    await page.goto("/sign-in");
    await otherPage.goto("/sign-in");

    const tries = await tryTooOften(page, {
      ...tooMany,
      attempt: async () => {
        await signIn(page, user.email, WRONG_PASSWORD);
      },
      whileRefused: async () => {
        await signIn(otherPage, user.email, PASSWORD);
        await expect(otherPage).toHaveURL("/onboarding");
      },
    });

    expect(tries).toStrictEqual(threePerTenSeconds);
  });

  test("signing up again and again has to wait", async ({
    user,
    otherPage: page,
  }) => {
    await page.goto("/sign-up");
    await page.getByLabel("Name").fill("Alex");

    const tries = await tryTooOften(page, {
      ...tooMany,
      attempt: async () => {
        await signIn(page, user.email, PASSWORD);
      },
    });

    expect(tries).toStrictEqual(threePerTenSeconds);
  });

  test("guessing the current password has to wait", async ({
    page,
    household: _,
  }) => {
    await page.goto("/profile");
    await page.getByLabel("New password").fill("battery staple");

    const tries = await tryTooOften(page, {
      ...tooMany,
      attempt: async () => {
        await page.getByLabel("Current password").fill(WRONG_PASSWORD);
        await page.getByRole("button", { name: "Change password" }).click();
      },
    });

    expect(tries).toStrictEqual(threePerTenSeconds);
  });

  test("signed-out visitors are sent to sign in", async ({ page }) => {
    await page.goto("/transactions");
    await expect(page).toHaveURL("/sign-in");
  });
});
