import type { Page } from "@playwright/test";

import {
  day,
  expect,
  householdMenu,
  PASSWORD,
  signIn,
  signInElsewhere,
  signUp,
  switchTo,
  test,
} from "./app.fixture.ts";
import { addHousehold } from "./app.ts";

const FIRST = "Test household";

const FOXES = "The Foxes";

const SERVER = "**/_serverFn/**";

const spend = (householdId: string, amount: number) =>
  [
    "transaction",
    {
      amount,
      kind: "spend",
      id: crypto.randomUUID(),
      household_id: householdId,
      date: day(0),
    },
  ] as const;

const open = async (page: Page, name: string) => {
  await page.getByRole("link", { name, exact: true }).click();
};

const amounts = (page: Page) =>
  page.getByRole("cell").filter({ hasText: /[€¥]/u });

const failOnce = async (page: Page, errors: string[]) => {
  await page.route(SERVER, async (route) => {
    await route.abort();
  });
  await open(page, "Bills");
  await expect(page.getByText("Something went wrong!")).toBeVisible();
  await page.unroute(SERVER);
  errors.splice(0);
};

test.describe("a page stays with its household", () => {
  test("when a save waits for the connection, and the page breaks meanwhile", async ({
    page,
    app,
    user,
    household,
    context,
    errors,
  }) => {
    await addHousehold(app, user.id, { name: FOXES });
    await page.goto("/");
    await switchTo(page, FIRST);
    await open(page, "Transactions");
    await page.getByRole("button", { name: "Add transaction" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel(/^Amount/u).fill("50");

    const secondTab = await context.newPage();
    await secondTab.goto("/");
    await switchTo(secondTab, FOXES);

    await context.setOffline(true);
    await dialog.getByRole("button", { name: "Add spend" }).click();
    await page.keyboard.press("Escape");
    await open(page, "Overview");
    await expect(page.getByText("Something went wrong!")).toBeVisible();
    errors.splice(0);

    const saved = page.waitForResponse(
      (response) => response.request().method() === "POST"
    );

    await context.setOffline(false);
    await saved;

    const { results } = await app.db
      .prepare('select household_id, amount from "transaction"')
      .all();

    expect(
      results.filter(({ household_id: id }) => id === household.id)
    ).toStrictEqual([{ household_id: household.id, amount: 5000 }]);
  });

  test("when a page didn't load, and the person goes back", async ({
    page,
    app,
    user,
    household,
    context,
    errors,
  }) => {
    const foxes = await addHousehold(app, user.id, {
      name: FOXES,
      currency: "JPY",
    });

    await household.insert([spend(household.id, 1234), spend(foxes, 777)]);
    await page.goto("/");
    await switchTo(page, FIRST);
    await open(page, "Transactions");
    await expect(amounts(page)).toHaveText(["€12.34"]);

    const secondTab = await context.newPage();
    await secondTab.goto("/");
    await switchTo(secondTab, FOXES);

    await failOnce(page, errors);
    await page.goBack();
    await expect(householdMenu(page)).toHaveText(FIRST);
    await expect(amounts(page)).toHaveText(["€12.34"]);
  });

  test("when another device switches during the sign-in", async ({
    page,
    app,
    user,
    household,
    otherPage,
  }) => {
    await addHousehold(app, user.id, { name: FOXES });
    await household.insert([
      [
        "budget",
        {
          id: crypto.randomUUID(),
          household_id: household.id,
          start_date: day(-3),
          end_date: day(3),
        },
      ],
    ]);
    await signInElsewhere(otherPage, user.email);
    await page.goto("/profile");
    await page.getByRole("button", { name: "Test", exact: true }).click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await expect(page.getByLabel("Email")).toBeVisible();

    let isFirst = true;
    let switched: Promise<void> | null = null;
    await page.route(SERVER, async (route) => {
      if (!isFirst) {
        switched ??= switchTo(otherPage, FIRST);
        await switched;
      }

      isFirst = false;
      await route.continue();
    });

    await signIn(page, user.email, PASSWORD);
    await expect(householdMenu(page)).toHaveText(FOXES);
    await expect(page.getByText("No budget for today")).toBeVisible();
  });
});

test.describe("a new page opens the household opened last", () => {
  test("for someone else who signed in in a second tab", async ({
    page,
    app,
    household: _,
    context,
    otherPage,
  }) => {
    const robin = await signUp(otherPage.context(), "Robin");
    await addHousehold(app, robin.id, { name: FOXES });
    await page.goto("/profile");

    const secondTab = await context.newPage();
    await secondTab.goto("/");
    await secondTab.getByRole("button", { name: "Test", exact: true }).click();
    await secondTab.getByRole("menuitem", { name: "Sign out" }).click();
    await signIn(secondTab, robin.email, PASSWORD);
    await expect(householdMenu(secondTab)).toHaveText(FOXES);

    await open(page, "Categories");
    await expect(page).toHaveURL("/categories");
    await expect(householdMenu(page)).toHaveText(FOXES);
    await expect(page.getByText("No categories yet.")).toBeVisible();
  });

  test("also when it was picked while it was on the screen", async ({
    page,
    app,
    user,
    household: _,
    context,
  }) => {
    await addHousehold(app, user.id, { name: FOXES });
    await page.goto("/");
    await switchTo(page, FIRST);
    await open(page, "Bills");

    const secondTab = await context.newPage();
    await secondTab.goto("/");
    await switchTo(secondTab, FOXES);

    await householdMenu(page).click();
    const answer = page.waitForResponse(SERVER);
    await page.getByRole("menuitemradio", { name: FIRST }).click();
    await answer;
    await expect(page).toHaveURL("/bills");

    await page.reload();
    await expect(householdMenu(page)).toHaveText(FIRST);
  });
});
