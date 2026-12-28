import { addFamily } from "./app.ts";
import { PASSWORD, day, expect, expectLimit, pick, signIn, signUp, test } from "./fixtures.ts";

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

test("guessing invite codes has to wait, but only for the one who guesses", async ({
  page,
  user: _,
  app,
  otherPage,
}) => {
  const owner = await signUp(otherPage.context(), "Robin");
  await addFamily(app, owner.id);
  await otherPage.goto("/family");
  const code = await otherPage.getByRole("button", { name: "Copy invite code" }).textContent();

  // From here on, a third person uses the other browser.
  await otherPage.context().clearCookies();
  await signUp(otherPage.context(), "Kim");
  await otherPage.goto("/onboarding");
  await otherPage.getByLabel("Invite code").fill(code ?? "");

  await page.goto("/onboarding");
  await page.getByLabel("Invite code").fill("WRONGONE");
  await expectLimit(page, {
    tries: 5,
    seconds: 60,
    refusal: "Too many tries. Wait a minute and try again.",
    attempt: () => page.getByRole("button", { name: "Join family" }).click(),
    whileRefused: async () => {
      await otherPage.getByRole("button", { name: "Join family" }).click();
      await expect(otherPage).toHaveURL("/");
    },
  });
});

test("the invite code can be copied, and says so for a moment", async ({ page, family: _ }) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/family");
  const button = page.getByRole("button", { name: "Copy invite code" });
  const check = button.locator(".lucide-check");
  await expect(check).toBeHidden();
  await button.click();
  await expect(check).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    await button.textContent(),
  );
  await expect(check).toBeHidden();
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

test("renaming a family keeps the look someone else just picked", async ({
  page,
  otherPage,
  user,
  family: _,
}) => {
  await page.goto("/family");
  await otherPage.goto("/sign-in");
  await signIn(otherPage, user.email, PASSWORD);
  await expect(otherPage).toHaveURL("/");
  await otherPage.goto("/family");
  await pick(otherPage, "#22c55e");
  await pick(otherPage, "star");
  await otherPage.getByRole("button", { name: "Save", exact: true }).click();
  await expect(otherPage.getByRole("button", { name: "Saved" })).toBeVisible();

  await page.getByLabel("Name", { exact: true }).fill("  The Owls ");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("link", { name: "The Owls" })).toBeVisible();
  // The page now has the other look too, and the name as it was saved.
  await expect(page.getByRole("radio", { name: "#22c55e" })).toBeChecked();
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue("The Owls");

  await page.reload();
  await expect(page.getByRole("radio", { name: "#22c55e" })).toBeChecked();
  await expect(page.getByRole("radio", { name: "star" })).toBeChecked();
});

test("Saved is only said about what is saved", async ({ page, otherPage, user, family: _ }) => {
  const name = page.getByLabel("Name", { exact: true });
  const save = page.getByRole("button", { name: /^Saved?$/ });
  await page.goto("/family");
  // The new name is saved, but the answer gets lost.
  await page.route("**/_serverFn/**", async (route) => {
    await route.fetch();
    await route.abort();
  });
  await name.fill("The Owls");
  await save.click();
  await expect(page.getByRole("alert")).toBeVisible();
  await page.unroute("**/_serverFn/**");
  await name.fill("Test family");
  await save.click();
  await expect(save).toHaveText("Saved");
  await expect(page.getByRole("alert")).toBeHidden();
  await page.reload();
  await expect(name).toHaveValue("Test family");

  // Saving without a change here shows the name someone else gave it.
  await otherPage.goto("/sign-in");
  await signIn(otherPage, user.email, PASSWORD);
  await expect(otherPage).toHaveURL("/");
  await otherPage.goto("/family");
  await otherPage.getByLabel("Name", { exact: true }).fill("The Foxes");
  await otherPage.getByRole("button", { name: "Save", exact: true }).click();
  await expect(otherPage.getByRole("button", { name: "Saved" })).toBeVisible();
  await save.click();
  await expect(name).toHaveValue("The Foxes");
  await expect(page.getByRole("link", { name: "The Foxes" })).toBeVisible();
});
