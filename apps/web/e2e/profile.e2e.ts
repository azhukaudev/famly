import { expect, PASSWORD, pick, signIn, test } from "./fixtures.ts";

test("a person can change their name and look", async ({ page, family: _ }) => {
  await page.goto("/profile");
  await page.getByLabel("Name", { exact: true }).fill("Robin");
  await pick(page, "#ec4899");
  await pick(page, "cat");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Robin" })).toBeVisible();

  await page.goto("/profile");
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue("Robin");
  await expect(page.getByRole("radio", { name: "#ec4899" })).toBeChecked();
  await expect(page.getByRole("radio", { name: "cat", exact: true })).toBeChecked();
});

test("a new password replaces the old one and signs out other browsers", async ({
  page,
  user,
  family: _,
  otherPage,
}) => {
  const newPassword = "battery staple";
  await otherPage.goto("/sign-in");
  await signIn(otherPage, user.email, PASSWORD);
  await expect(otherPage).toHaveURL("/");

  await page.goto("/profile");
  await page.getByLabel("Current password").fill("not the password");
  await page.getByLabel("New password").fill(newPassword);
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText("Invalid password")).toBeVisible();

  await page.getByLabel("Current password").fill(PASSWORD);
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByRole("button", { name: "Password changed" })).toBeVisible();

  await otherPage.goto("/");
  await expect(otherPage).toHaveURL("/sign-in");
  await signIn(otherPage, user.email, PASSWORD);
  await expect(otherPage.getByText("Invalid email or password")).toBeVisible();
  await signIn(otherPage, user.email, newPassword);
  await expect(otherPage).toHaveURL("/");

  // The browser that changed it stays signed in.
  await page.goto("/profile");
  await expect(page).toHaveURL("/profile");
});

test("a person can't lose their name", async ({ page, family: _ }) => {
  await page.goto("/profile");
  await page.getByLabel("Name", { exact: true }).fill(" ");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText("Enter your name");

  await page.getByLabel("Name", { exact: true }).fill("Robin");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Robin" })).toBeVisible();
  await expect(page.getByRole("alert")).toBeHidden();
});

test("a new password that can't be sent says so", async ({ page, family: _ }) => {
  await page.goto("/profile");
  await page.route("**/api/auth/change-password", (route) => route.abort());
  await page.getByLabel("Current password").fill(PASSWORD);
  await page.getByLabel("New password").fill("battery staple");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByRole("alert")).toHaveText("Something went wrong. Try again.");

  await page.unroute("**/api/auth/change-password");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByRole("button", { name: "Password changed" })).toBeVisible();
});
