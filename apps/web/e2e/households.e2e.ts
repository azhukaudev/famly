import type { Page } from "@playwright/test";

import {
  day,
  expect,
  householdMenu,
  signUp,
  switchTo,
  test,
} from "./app.fixture.ts";
import { addHousehold } from "./app.ts";

const FOXES = "The Foxes";

const FIRST = "Test household";

const ADD_HOUSEHOLD = "/add-household";

const SERVER = "**/_serverFn/**";

const nameField = (page: Page) => page.getByLabel("Household name");

const create = async (page: Page) => {
  await page.getByRole("button", { name: "Create household" }).click();
};

const addSpend = async (page: Page, amount: string) => {
  await page.getByRole("button", { name: "Add transaction" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(/^Amount/u).fill(amount);
  await dialog.getByRole("button", { name: "Add spend" }).click();
  await expect(dialog).toBeHidden();
};

const amounts = (page: Page) =>
  page.getByRole("cell").filter({ hasText: /[€¥]/u });

test.describe("a person in two households", () => {
  test("switches between them, and sees only the open one's money", async ({
    page,
    app,
    user,
    household,
  }) => {
    await household.insert([
      [
        "transaction",
        {
          kind: "spend",
          id: crypto.randomUUID(),
          household_id: household.id,
          amount: 1234,
          date: day(0),
        },
      ],
    ]);
    await addHousehold(app, user.id, { name: FOXES, currency: "JPY" });

    await page.goto("/transactions");
    await expect(householdMenu(page)).toHaveText(FOXES);
    await expect(page.getByText("No transactions yet.")).toBeVisible();

    await switchTo(page, FIRST);
    await expect(page).toHaveURL("/");
    await page.getByRole("link", { name: "Transactions" }).click();
    await expect(amounts(page)).toHaveText(["€12.34"]);
  });

  test("sees both in the list, and gets the one opened last on the next visit", async ({
    page,
    app,
    user,
    household: _,
  }) => {
    await addHousehold(app, user.id, { name: FOXES });
    await page.goto("/");
    await switchTo(page, FIRST);
    await page.goto("/bills");
    await expect(householdMenu(page)).toHaveText(FIRST);
    await householdMenu(page).click();
    await expect(page.getByRole("menuitemradio")).toHaveText([FIRST, FOXES]);
    await expect(
      page.getByRole("menuitemradio", { name: FIRST })
    ).toBeChecked();
  });

  test("saves to the household on the screen, even after opening another one in a second tab", async ({
    page,
    app,
    user,
    household: _,
    context,
  }) => {
    await addHousehold(app, user.id, { name: FOXES, currency: "JPY" });
    await page.goto("/transactions");
    await expect(householdMenu(page)).toHaveText(FOXES);

    const secondTab = await context.newPage();
    await secondTab.goto("/");
    await switchTo(secondTab, FIRST);

    await addSpend(page, "500");
    await expect(amounts(page)).toHaveText(["¥500"]);
    await page.getByRole("link", { name: "Overview" }).click();
    await page.getByRole("link", { name: "Transactions" }).click();
    await expect(householdMenu(page)).toHaveText(FOXES);
    await expect(amounts(page)).toHaveText(["¥500"]);

    await secondTab.getByRole("link", { name: "Transactions" }).click();
    await expect(secondTab.getByText("No transactions yet.")).toBeVisible();
  });

  test("hears about it when a switch fails, and can try again", async ({
    page,
    app,
    user,
    household: _,
  }) => {
    await addHousehold(app, user.id, { name: FOXES });
    await page.goto("/");
    await householdMenu(page).click();
    await page.route(SERVER, async (route) => {
      await route.abort();
    });
    await page.getByRole("menuitemradio", { name: FIRST }).click();
    await expect(page.getByRole("alert")).toBeVisible();

    await page.unroute(SERVER);
    await page.getByRole("menuitemradio", { name: FIRST }).click();
    await expect(householdMenu(page)).toHaveText(FIRST);
  });
});

test.describe("adding a household", () => {
  test("a member creates another one, and it opens", async ({
    page,
    household: _,
  }) => {
    await page.goto("/");
    await householdMenu(page).click();
    await page.getByRole("menuitem", { name: "Add household" }).click();
    await expect(page).toHaveURL(ADD_HOUSEHOLD);

    await nameField(page).fill(FOXES);
    await create(page);
    await expect(page).toHaveURL("/");
    await expect(householdMenu(page)).toHaveText(FOXES);

    await page.getByRole("link", { name: "Categories" }).click();
    await expect(
      page.getByRole("cell", { name: "Groceries", exact: true })
    ).toBeVisible();
  });

  test("a member joins another one with its code, but only once", async ({
    page,
    app,
    household: _,
    otherPage,
  }) => {
    const robin = await signUp(otherPage.context(), "Robin");
    const id = await addHousehold(app, robin.id, { name: FOXES });
    const code = id.slice(0, 8);

    await page.goto(ADD_HOUSEHOLD);
    await page.getByLabel("Invite code").fill(code);
    await page.getByRole("button", { name: "Join household" }).click();
    await expect(householdMenu(page)).toHaveText(FOXES);

    await page.goto(ADD_HOUSEHOLD);
    await page.getByLabel("Invite code").fill(code);
    await page.getByRole("button", { name: "Join household" }).click();
    await expect(page.getByRole("alert")).toHaveText(
      "You are already in this household."
    );

    await page.goto("/household");
    await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(2);
  });

  test("a new person creates one, and only one when the answer gets lost", async ({
    page,
    app,
    user,
  }) => {
    await page.goto("/onboarding");
    await nameField(page).fill("The Foxs");
    await page.route(
      SERVER,
      async (route) => {
        await route.fetch();
        await route.abort();
      },
      { times: 1 }
    );
    await create(page);
    await expect(page.getByRole("alert")).toBeVisible();

    await nameField(page).fill(FOXES);
    await create(page);
    await expect(householdMenu(page)).toHaveText(FOXES);

    const { results } = await app.db
      .prepare("select household_id from household_member where user_id = ?")
      .bind(user.id)
      .all();

    expect(results).toHaveLength(1);
  });
});
