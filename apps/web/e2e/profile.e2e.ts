import type { Page } from "@playwright/test";

import {
  expect,
  PASSWORD,
  pick,
  signIn,
  signInElsewhere,
  test,
  WRONG_PASSWORD,
} from "./app.fixture.ts";

const NEW_PASSWORD = "battery staple";

const changeButton = (page: Page) =>
  page.getByRole("button", { name: "Change password" });

const changePassword = async (page: Page, current: string) => {
  await page.getByLabel("Current password").fill(current);
  await page.getByLabel("New password").fill(NEW_PASSWORD);
  await changeButton(page).click();
};

const changedButton = (page: Page) =>
  page.getByRole("button", { name: "Password changed" });

test.describe("the profile", () => {
  test("a person can change their name and look", async ({
    page,
    household: _,
  }) => {
    await page.goto("/profile");
    await page.getByLabel("Name", { exact: true }).fill("Robin");
    await pick(page, "#ec4899");
    await pick(page, "cat");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("button", { name: "Robin" })).toBeVisible();

    await page.goto("/profile");
    await expect(page.getByLabel("Name", { exact: true })).toHaveValue("Robin");
    await expect(page.getByRole("radio", { name: "#ec4899" })).toBeChecked();
    await expect(
      page.getByRole("radio", { name: "cat", exact: true })
    ).toBeChecked();
  });

  test("a new password needs the current one", async ({
    page,
    household: _,
  }) => {
    await page.goto("/profile");
    await changePassword(page, WRONG_PASSWORD);
    await expect(page.getByText("Invalid password")).toBeVisible();

    await changePassword(page, PASSWORD);
    await expect(changedButton(page)).toBeVisible();
  });

  test("a new password replaces the old one and signs out other browsers", async ({
    page,
    user,
    household: _,
    otherPage,
  }) => {
    await signInElsewhere(otherPage, user.email);

    await page.goto("/profile");
    await changePassword(page, PASSWORD);
    await expect(changedButton(page)).toBeVisible();

    await otherPage.goto("/");
    await expect(otherPage).toHaveURL("/sign-in");
    await signIn(otherPage, user.email, PASSWORD);
    await expect(
      otherPage.getByText("Invalid email or password")
    ).toBeVisible();
    await signIn(otherPage, user.email, NEW_PASSWORD);
    await expect(otherPage).toHaveURL("/");

    await page.goto("/profile");
    await expect(page).toHaveURL("/profile");
  });

  test("a person can't lose their name", async ({ page, household: _ }) => {
    await page.goto("/profile");
    await page.getByLabel("Name", { exact: true }).fill(" ");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("alert")).toHaveText("Enter your name");

    await page.getByLabel("Name", { exact: true }).fill("Robin");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("button", { name: "Robin" })).toBeVisible();
    await expect(page.getByRole("alert")).toBeHidden();
  });

  test("a new password that can't be sent says so", async ({
    page,
    household: _,
  }) => {
    await page.goto("/profile");
    await page.route("**/api/auth/change-password", async (route) => {
      await route.abort();
    });
    await changePassword(page, PASSWORD);
    await expect(page.getByRole("alert")).toHaveText(
      "Something went wrong. Try again."
    );

    await page.unroute("**/api/auth/change-password");
    await changeButton(page).click();
    await expect(changedButton(page)).toBeVisible();
  });
});
