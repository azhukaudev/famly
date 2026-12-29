import { expect, test as base } from "@playwright/test";
import type { BrowserContext, Page } from "@playwright/test";
import { z } from "zod";

import { addHousehold, startApp } from "./app.ts";
import type { App, Rows } from "./app.ts";

export { expect } from "@playwright/test";

const signUpResult = z.object({ user: z.object({ id: z.string() }) });

export const PASSWORD = "correct horse";

export const WRONG_PASSWORD = "not the password";

interface Fixtures {
  /** What went wrong on the pages so far. Anything in here fails the test. */
  errors: string[];
  /** A second person's browser, signed out. */
  otherPage: Page;
  /** The browser is signed in as a new user without a household. */
  user: { id: string; email: string };
  /** The browser is signed in as the only member of a new, empty EUR household. */
  household: {
    id: string;
    /** Adds rows straight to the database, to start a test from. */
    insert: (rows: Rows) => Promise<void>;
  };
}

interface WorkerFixtures {
  app: App;
}

export const test = base.extend<Fixtures, WorkerFixtures>({
  app: [
    async ({ browserName: _ }, provide) => {
      const app = await startApp();
      await provide(app);
      await app.stop();
    },
    { scope: "worker" },
  ],

  baseURL: async ({ app }, provide) => {
    await provide(app.url);
  },

  extraHTTPHeaders: async ({ baseURL }, provide) => {
    await provide(visitorHeaders(baseURL ?? ""));
  },

  errors: [
    async ({ browserName: _ }, provide) => {
      const errors: string[] = [];
      await provide(errors);
      expect(errors, "errors on the page").toStrictEqual([]);
    },
    { auto: true },
  ],

  page: async ({ page, errors }, provide) => {
    prepare(page, errors);
    await provide(page);
  },

  otherPage: async ({ browser, baseURL, errors }, provide) => {
    const context = await browser.newContext({
      extraHTTPHeaders: visitorHeaders(baseURL ?? ""),
    });

    const page = await context.newPage();
    prepare(page, errors);
    await provide(page);
    await context.close();
  },

  user: async ({ context }, provide) => {
    await provide(await signUp(context, "Test"));
  },

  household: async ({ app, user }, provide) => {
    await provide({ id: await addHousehold(app, user.id), insert: app.insert });
  },
});

/** Sign-up is limited per address, so every visitor comes from its own. */
export const visitorHeaders = (origin: string) => {
  const address = `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 256)).join(".")}`;

  return { "cf-connecting-ip": address, origin };
};

/** Collects the page's errors, and makes `goto` wait until the page can be used. */
export const prepare = (page: Page, errors: string[]) => {
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (
      message.type() === "error" &&
      !message.text().startsWith("Failed to load resource")
    ) {
      errors.push(message.text());
    }
  });
  page.on("response", (response) => {
    if (response.status() >= 500) {
      errors.push(`${response.status()} from ${response.url()}`);
    }
  });

  const goto = page.goto.bind(page);
  page.goto = async (url, options) => {
    const response = await goto(url, options);
    await reactTakesOver(page);

    return response;
  };
};

/** Creates an account without a household, and signs the browser in. */
export const signUp = async (context: BrowserContext, name: string) => {
  const email = `${crypto.randomUUID()}@example.com`;

  const response = await context.request.post("/api/auth/sign-up/email", {
    data: { name, email, password: PASSWORD },
  });

  expect(response.status(), "sign-up").toBe(200);
  const { user } = signUpResult.parse(await response.json());

  return { id: user.id, email };
};

/** Fills in and sends the open form: the one to sign in, or the one to sign up. */
export const signIn = async (page: Page, email: string, password: string) => {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("main").locator('button[type="submit"]').click();
};

/** Signs in with a second browser, which is on Overview after that. */
export const signInElsewhere = async (page: Page, email: string) => {
  await page.goto("/sign-in");
  await signIn(page, email, PASSWORD);
  await page.waitForURL("/");
};

/** Answers "Delete" to the question that is open. */
export const confirmDelete = async (page: Page) => {
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Delete" })
    .click();
};

interface Limit {
  tries: number;
  refusal: string;
  attempt: () => Promise<void>;
  /** Runs while the attempts on `page` are refused. */
  whileRefused?: () => Promise<void>;
}

const countingWindow = () => Math.floor(Date.now() / 10_000);

const windowHasRoom = () => (Date.now() / 1000) % 10 <= 5;

const minuteHasRoom = () => (Date.now() / 1000) % 60 <= 32;

/** Waits for the start of a minute. For `beforeAll`, so the test has all its time for itself. */
export const startOfMinute = async () => {
  await expect.poll(minuteHasRoom, { timeout: 29_000 }).toBeTruthy();
};

/**
 * Tries once more than is allowed, and again in the next 10 seconds. Says which tries were refused.
 * The limiter starts counting anew every 10 seconds, so all tries but the last fit in one window.
 */
export const tryTooOften = async (page: Page, limit: Limit) => {
  const isRefused = async () => {
    const answer = page.waitForResponse(
      (response) => response.request().method() === "POST"
    );

    await limit.attempt();

    const response = await answer;
    const body = await response.text();

    return body.includes(limit.refusal);
  };

  await expect.poll(windowHasRoom, { timeout: 6000 }).toBeTruthy();

  const refused = await Array.fromAsync(
    { length: limit.tries + 1 },
    async () => await isRefused()
  );

  await expect(page.getByText(limit.refusal)).toBeVisible();
  await limit.whileRefused?.();

  const last = countingWindow();

  await expect.poll(countingWindow, { timeout: 15_000 }).toBeGreaterThan(last);

  return { refused, refusedLater: await isRefused() };
};

const reactTakesOver = async (page: Page) => {
  await page.waitForFunction(() =>
    [...document.querySelectorAll("a, button, input")].every((element) =>
      Object.keys(element).some((key) => key.startsWith("__reactProps$"))
    )
  );
};

/** The button in the header with the open household's name. */
export const householdMenu = (page: Page) =>
  page.getByRole("button", { name: /^Household /u });

/** Opens another household from the header. */
export const switchTo = async (page: Page, name: string) => {
  await householdMenu(page).click();
  await page.getByRole("menuitemradio", { name }).click();
  await expect(householdMenu(page)).toHaveText(name);
};

/** Picks a color or an icon. Its radio is hidden, so this clicks what people see: the label. */
export const pick = async (page: Page, name: string) => {
  const radio = page.getByRole("radio", { name, exact: true });
  await page.locator("label").filter({ has: radio }).click();
  await expect(radio).toBeChecked();
};

/** The value of a "Spent", "Left", … number on the page. */
export const stat = (page: Page, label: string | RegExp) =>
  page
    .locator("dl > div")
    .filter({ has: page.getByText(label, { exact: true }) })
    .locator("dd");

/** The UTC date `offset` days from today, as "YYYY-MM-DD". */
export const day = (offset: number) =>
  new Date(Date.now() + offset * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
