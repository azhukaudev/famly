import type { Page } from "@playwright/test";

import {
  day,
  expect,
  pick,
  signInElsewhere,
  signUp,
  test,
  startOfMinute,
  tryTooOften,
} from "./app.fixture.ts";
import { addFamily } from "./app.ts";

const ONBOARDING = "/onboarding";

const WRONG_CODE = "WRONGONE";

const inviteCode = (page: Page) =>
  page.getByRole("button", { name: "Copy invite code" });

const codeField = (page: Page) => page.getByLabel("Invite code");

const joinButton = (page: Page) =>
  page.getByRole("button", { name: "Join family" });

test.describe("the family", () => {
  test("a wrong invite code is refused, and can be corrected", async ({
    page,
    family: _,
    otherPage,
  }) => {
    await page.goto("/family");
    const code = await inviteCode(page).textContent();

    await signUp(otherPage.context(), "Robin");
    await otherPage.goto(ONBOARDING);
    await codeField(otherPage).fill(WRONG_CODE);
    await joinButton(otherPage).click();
    await expect(
      otherPage.getByText("No family has this invite code.")
    ).toBeVisible();

    await codeField(otherPage).fill(code ?? "");
    await joinButton(otherPage).click();
    await expect(otherPage).toHaveURL("/");
  });

  test("a second person joins with the code, and both see the same money", async ({
    page,
    family,
    otherPage,
  }) => {
    await family.insert([
      [
        "income",
        {
          id: crypto.randomUUID(),
          family_id: family.id,
          amount: 200_000,
          date: day(0),
        },
      ],
    ]);
    await page.goto("/family");
    const code = await inviteCode(page).textContent();

    await signUp(otherPage.context(), "Robin");
    await otherPage.goto(ONBOARDING);
    await codeField(otherPage).fill(code ?? "");
    await joinButton(otherPage).click();
    await expect(otherPage).toHaveURL("/");

    await otherPage.getByRole("link", { name: "Incomes" }).click();
    await expect(
      otherPage.getByRole("cell", { name: "€2,000.00" })
    ).toBeVisible();

    await otherPage.getByRole("link", { name: "Spends" }).click();
    await otherPage.getByRole("button", { name: "Add spend" }).click();
    const dialog = otherPage.getByRole("dialog");
    await dialog.getByLabel("Amount (EUR)").fill("12.34");
    await dialog.getByRole("button", { name: "Add spend" }).click();
    await expect(otherPage.getByRole("cell", { name: "€12.34" })).toBeVisible();

    await page.goto("/spends");
    await expect(
      page.getByRole("row").filter({ hasText: "€12.34" })
    ).toContainText("Robin");
    await page.goto("/family");
    await expect(
      page.getByRole("listitem").filter({ hasText: "Robin" })
    ).toBeVisible();
  });

  test.describe("guessing", () => {
    test.beforeAll(async () => {
      await startOfMinute();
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
      const code = await inviteCode(otherPage).textContent();

      await otherPage.context().clearCookies();
      await signUp(otherPage.context(), "Kim");
      await otherPage.goto(ONBOARDING);
      await codeField(otherPage).fill(code ?? "");

      await page.goto(ONBOARDING);
      await codeField(page).fill(WRONG_CODE);

      const tries = await tryTooOften(page, {
        tries: 5,
        refusal: "Too many tries. Wait a minute and try again.",
        attempt: async () => {
          await joinButton(page).click();
        },
        whileRefused: async () => {
          await joinButton(otherPage).click();
          await expect(otherPage).toHaveURL("/");
        },
      });

      expect(tries).toStrictEqual({
        refused: [false, false, false, false, false, true],
        refusedLater: true,
      });
    });
  });

  test("the invite code can be copied, and says so for a moment", async ({
    page,
    family: _,
  }) => {
    await page
      .context()
      .grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/family");
    const button = inviteCode(page);
    const code = await button.textContent();
    await button.click();
    await expect(
      page.getByRole("button", { name: "Copied invite code" })
    ).toBeVisible();
    expect(
      await page.evaluate(async () => await navigator.clipboard.readText())
    ).toBe(code);
    await expect(button).toBeVisible();
  });

  test("a family can be renamed and get a new look", async ({
    page,
    family: _,
  }) => {
    await page.goto("/family");
    await page.getByLabel("Name", { exact: true }).fill("The Foxes");
    await pick(page, "#f97316");
    await pick(page, "rocket");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("link", { name: "The Foxes" })).toBeVisible();

    await page.goto("/family");
    await expect(page.getByLabel("Name", { exact: true })).toHaveValue(
      "The Foxes"
    );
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

  test("a name is shown as it was saved, without the spaces around it", async ({
    page,
    family: _,
  }) => {
    const name = page.getByLabel("Name", { exact: true });
    await page.goto("/family");
    await name.fill("  The Owls ");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("link", { name: "The Owls" })).toBeVisible();
    await expect(name).toHaveValue("The Owls");
  });

  test("renaming a family keeps the look someone else just picked", async ({
    page,
    otherPage,
    user,
    family: _,
  }) => {
    await page.goto("/family");
    await signInElsewhere(otherPage, user.email);
    await otherPage.goto("/family");
    await pick(otherPage, "#22c55e");
    await pick(otherPage, "star");
    await otherPage.getByRole("button", { name: "Save", exact: true }).click();
    await expect(
      otherPage.getByRole("button", { name: "Saved" })
    ).toBeVisible();

    await page.getByLabel("Name", { exact: true }).fill("The Owls");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("link", { name: "The Owls" })).toBeVisible();
    await expect(page.getByRole("radio", { name: "#22c55e" })).toBeChecked();

    await page.reload();
    await expect(page.getByRole("radio", { name: "#22c55e" })).toBeChecked();
    await expect(page.getByRole("radio", { name: "star" })).toBeChecked();
  });

  test("a save without an answer isn't called saved, and can be taken back", async ({
    page,
    family: _,
  }) => {
    const name = page.getByLabel("Name", { exact: true });
    const save = page.getByRole("button", { name: /^Saved?$/u });
    await page.goto("/family");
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
  });

  test("saving without a change shows the name someone else gave it", async ({
    page,
    otherPage,
    user,
    family: _,
  }) => {
    await page.goto("/family");
    await signInElsewhere(otherPage, user.email);
    await otherPage.goto("/family");
    await otherPage.getByLabel("Name", { exact: true }).fill("The Foxes");
    await otherPage.getByRole("button", { name: "Save", exact: true }).click();
    await expect(
      otherPage.getByRole("button", { name: "Saved" })
    ).toBeVisible();

    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByLabel("Name", { exact: true })).toHaveValue(
      "The Foxes"
    );
    await expect(page.getByRole("link", { name: "The Foxes" })).toBeVisible();
  });
});
