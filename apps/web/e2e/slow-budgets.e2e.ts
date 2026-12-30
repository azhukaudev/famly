import type { Page } from "@playwright/test";

import {
  confirmDelete,
  day,
  expect,
  signInElsewhere,
  test,
} from "./app.fixture.ts";
import type { Rows } from "./app.ts";

const SERVER = "**/_serverFn/**";

const EDIT = "Edit budget";

const NO_ANSWER = "Can't reach Famly. Check your connection and try again.";

const now = (householdId: string, id: string) =>
  [
    [
      "budget",
      {
        id,
        household_id: householdId,
        name: "Now",
        start_date: day(-5),
        end_date: day(5),
      },
    ],
  ] satisfies Rows;

const holdFirstSave = async (page: Page) => {
  const sent = Promise.withResolvers<undefined>();
  const end = Promise.withResolvers<"arrive" | "break">();
  let isFirst = true;

  await page.route(SERVER, async (route) => {
    if (route.request().method() !== "POST" || !isFirst) {
      await route.fallback();

      return;
    }

    isFirst = false;
    sent.resolve(undefined);
    await ((await end.promise) === "arrive" ? route.continue() : route.abort());
  });

  return {
    sent: sent.promise,
    arrive: async () => {
      const answer = page.waitForResponse(
        (response) => response.request().method() === "POST"
      );

      end.resolve("arrive");
      await answer;
    },
    fail: () => {
      end.resolve("break");
    },
  };
};

const dialogOf = (page: Page) => page.getByRole("dialog");

const failure = (page: Page) =>
  page.getByRole("listitem").filter({ hasText: "Your last change failed" });

const deleteOn = async (page: Page, path: string, name: string) => {
  await page.goto(path);
  await page.getByRole("button", { name }).click();
  await confirmDelete(page);
  await expect(page.getByRole("button", { name })).toBeHidden();
};

const newBudget = async (page: Page, name: string) => {
  await page.getByRole("button", { name: "New budget" }).click();
  await dialogOf(page).getByLabel("Name").fill(name);
};

const create = async (page: Page) => {
  await dialogOf(page).getByRole("button", { name: "Create budget" }).click();
};

test.describe("a budget that saves slowly", () => {
  test("leaves the next dialog alone", async ({ page, household }) => {
    await household.insert(now(household.id, crypto.randomUUID()));
    await page.goto("/budgets");
    const save = await holdFirstSave(page);
    await newBudget(page, "First");
    await create(page);
    await save.sent;
    await page.keyboard.press("Escape");
    await expect(dialogOf(page)).toBeHidden();

    await newBudget(page, "Second");
    await save.arrive();
    await expect(
      page.getByRole("link", { name: "First", includeHidden: true })
    ).toBeAttached();
    await expect(dialogOf(page).getByLabel("Name")).toHaveValue("Second");
    await dialogOf(page).getByLabel("Start").fill(day(80));
    await dialogOf(page).getByLabel("End").fill(day(90));
    await create(page);
    await expect(dialogOf(page)).toBeHidden();
    await expect(page.getByRole("link", { name: "Second" })).toBeVisible();
  });

  test("says why it was refused, also when its dialog is closed", async ({
    page,
    household,
  }) => {
    await household.insert(now(household.id, crypto.randomUUID()));
    await page.goto("/budgets");
    const save = await holdFirstSave(page);
    await newBudget(page, "Trip");
    await dialogOf(page).getByLabel("Start").fill(day(5));
    await create(page);
    await save.sent;
    await page.keyboard.press("Escape");
    await save.arrive();
    await expect(failure(page)).toContainText("These dates overlap Now.");

    await newBudget(page, "Another trip");
    await failure(page).getByRole("button", { name: "Close toast" }).click();
    await expect(failure(page)).toBeHidden();
    await expect(dialogOf(page).getByLabel("Name")).toHaveValue("Another trip");
  });

  test("isn't created after Cancel without a connection", async ({
    page,
    context,
    household,
  }) => {
    await household.insert(now(household.id, crypto.randomUUID()));
    await page.goto("/budgets");
    await newBudget(page, "Never mind");
    await context.setOffline(true);
    await create(page);
    await expect(dialogOf(page).getByRole("alert")).toHaveText(NO_ANSWER);
    await dialogOf(page).getByRole("button", { name: "Cancel" }).click();
    await context.setOffline(false);

    await newBudget(page, "This one");
    await create(page);
    await expect(page.getByRole("link", { name: "This one" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Never mind" })).toBeHidden();
  });

  test("says that its limits failed, also on another page", async ({
    page,
    household,
  }) => {
    const id = crypto.randomUUID();
    await household.insert([
      ...now(household.id, id),
      [
        "category",
        { id: crypto.randomUUID(), household_id: household.id, name: "Food" },
      ],
    ]);
    await page.goto(`/budgets/${id}`);
    const save = await holdFirstSave(page);
    await page.getByLabel("Food limit").fill("50");
    await page.getByRole("button", { name: "Save limits" }).click();
    await save.sent;
    await page.getByRole("link", { name: "Overview" }).click();
    await expect(page.getByText("No limits yet.")).toBeVisible();

    save.fail();
    await expect(failure(page)).toContainText(NO_ANSWER);
  });

  test("is deleted without leaving the page opened meanwhile", async ({
    page,
    household,
  }) => {
    const id = crypto.randomUUID();
    await household.insert(now(household.id, id));
    await page.goto(`/budgets/${id}`);
    const save = await holdFirstSave(page);
    await page.getByRole("button", { name: "Delete budget" }).click();
    await confirmDelete(page);
    await save.sent;
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Cancel" })
      .click();
    await page.getByRole("link", { name: "Overview" }).click();
    await expect(page.getByText("No limits yet.")).toBeVisible();

    await save.arrive();
    await expect(page.getByText("No budget for today")).toBeVisible();
    await expect(page).toHaveURL("/");
  });
});

test.describe("on a computer in dark mode", () => {
  test.use({ colorScheme: "dark" });

  test("a failure keeps its dark text on white", async ({
    page,
    household,
  }) => {
    await household.insert(now(household.id, crypto.randomUUID()));
    await page.goto("/budgets");
    const save = await holdFirstSave(page);
    await newBudget(page, "Trip");
    await create(page);
    await save.sent;
    await page.keyboard.press("Escape");
    save.fail();
    await expect(failure(page).getByText(NO_ANSWER)).toHaveCSS(
      "color",
      "rgb(63, 63, 63)"
    );
  });
});

test.describe("a budget that two people change", () => {
  test("keeps the name of one and the dates of the other", async ({
    page,
    otherPage,
    household,
    user,
  }) => {
    const id = crypto.randomUUID();
    await household.insert(now(household.id, id));
    const title = page.getByRole("heading", { level: 1 });

    const edit = async (who: Page, label: string, value: string) => {
      await who.getByRole("button", { name: EDIT }).click();
      await dialogOf(who).getByLabel(label).fill(value);
    };

    const save = async (who: Page) => {
      await dialogOf(who).getByRole("button", { name: "Save" }).click();
      await expect(dialogOf(who)).toBeHidden();
    };

    await page.goto(`/budgets/${id}`);
    await edit(page, "End", day(20));

    await signInElsewhere(otherPage, user.email);
    await otherPage.goto(`/budgets/${id}`);
    await edit(otherPage, "Name", "Holidays by Robin");
    await save(otherPage);

    await save(page);
    await expect(title).toContainText("Holidays by Robin");
    await page.getByRole("button", { name: EDIT }).click();
    await expect(dialogOf(page).getByLabel("End")).toHaveValue(day(20));
  });

  test("says when what someone typed for is deleted by the other", async ({
    page,
    otherPage,
    household,
    user,
  }) => {
    const id = crypto.randomUUID();
    const shared = { id: crypto.randomUUID(), household_id: household.id };
    await household.insert([
      ...now(household.id, id),
      ["category", { ...shared, name: "Food" }],
      ["bill", { ...shared, name: "Rent", amount: 1000 }],
    ]);
    await page.goto(`/budgets/${id}`);
    await page.getByLabel("Food limit").fill("50");
    await page.getByLabel("Rent amount").fill("60");

    await signInElsewhere(otherPage, user.email);
    await deleteOn(otherPage, "/categories", "Delete Food");
    await deleteOn(otherPage, "/bills", "Delete Rent");

    await page.getByRole("button", { name: "Save limits" }).click();
    await expect(
      page.getByText("A category was deleted, and its limit with it.")
    ).toBeVisible();
    await expect(
      page.getByText("A bill was deleted, and its amount with it.")
    ).toBeVisible();
  });
});

test.describe("the browser's tabs", () => {
  test("show a budget's new name", async ({ page, household }) => {
    const id = crypto.randomUUID();
    await household.insert(now(household.id, id));
    await page.goto(`/budgets/${id}`);
    await expect(page).toHaveTitle("Now · Famly");
    await page.getByRole("button", { name: EDIT }).click();
    await dialogOf(page).getByLabel("Name").fill("Later");
    await dialogOf(page).getByRole("button", { name: "Save" }).click();
    await expect(page).toHaveTitle("Later · Famly");
  });

  test("open a budget next to the list", async ({
    page,
    context,
    household,
  }) => {
    const id = crypto.randomUUID();
    await household.insert(now(household.id, id));
    await page.goto("/budgets");
    const opened = context.waitForEvent("page");
    await page
      .getByRole("link", { name: "Now" })
      .click({ modifiers: ["ControlOrMeta"] });
    const tab = await opened;
    await expect(tab).toHaveURL(`/budgets/${id}`);
    await expect(tab.getByRole("heading", { level: 1 })).toContainText("Now");
    await expect(page).toHaveURL("/budgets");
  });
});
