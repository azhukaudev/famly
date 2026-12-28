import { expect, test as base } from "@playwright/test";
import type { BrowserContext, Page } from "@playwright/test";
import { z } from "zod";

import { addFamily, startApp } from "./app.ts";
import type { App, Rows } from "./app.ts";

const signUpResult = z.object({ user: z.object({ id: z.string() }) });

export const PASSWORD = "correct horse";

type Fixtures = {
  /** What went wrong on the pages so far. Anything in here fails the test. */
  errors: Array<string>;
  /** A second person's browser, signed out. */
  otherPage: Page;
  /** The browser is signed in as a new user without a family. */
  user: { id: string; email: string };
  /** The browser is signed in as the only member of a new, empty EUR family. */
  family: {
    id: string;
    /** Adds rows straight to the database, to start a test from. */
    insert: (rows: Rows) => Promise<void>;
  };
};

type WorkerFixtures = { app: App };

export const test = base.extend<Fixtures, WorkerFixtures>({
  app: [
    // Playwright reads fixture names from this pattern, even when there are none.
    // oxlint-disable-next-line no-empty-pattern
    async ({}, provide) => {
      const app = await startApp();
      await provide(app);
      await app.stop();
    },
    { scope: "worker" },
  ],

  baseURL: async ({ app }, provide) => provide(app.url),

  extraHTTPHeaders: async ({ baseURL }, provide) => provide(visitorHeaders(baseURL ?? "")),

  errors: [
    // oxlint-disable-next-line no-empty-pattern
    async ({}, provide) => {
      const errors: Array<string> = [];
      await provide(errors);
      expect(errors, "errors on the page").toEqual([]);
    },
    { auto: true },
  ],

  page: async ({ page, errors }, provide) => {
    prepare(page, errors);
    await provide(page);
  },

  otherPage: async ({ browser, baseURL, errors }, provide) => {
    const context = await browser.newContext({ extraHTTPHeaders: visitorHeaders(baseURL ?? "") });
    const page = await context.newPage();
    prepare(page, errors);
    await provide(page);
    await context.close();
  },

  user: async ({ context }, provide) => provide(await signUp(context, "Test")),

  family: async ({ app, user }, provide) =>
    provide({ id: await addFamily(app, user.id), insert: app.insert }),
});

/** Sign-up is limited per address, so every visitor comes from its own. */
export function visitorHeaders(origin: string) {
  const address = `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 256)).join(".")}`;
  return { "cf-connecting-ip": address, origin };
}

/** Collects the page's errors, and makes `goto` wait until the page can be used. */
export function prepare(page: Page, errors: Array<string>) {
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    // Answers like "wrong password" log this too. Real failures are caught below.
    if (message.type() === "error" && !message.text().startsWith("Failed to load resource")) {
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
    await hydrated(page);
    return response;
  };
}

/** Creates an account without a family, and signs the browser in. */
export async function signUp(context: BrowserContext, name: string) {
  const email = `${crypto.randomUUID()}@example.com`;
  const response = await context.request.post("/api/auth/sign-up/email", {
    data: { name, email, password: PASSWORD },
  });
  expect(response.status(), "sign-up").toBe(200);
  const { user } = signUpResult.parse(await response.json());
  return { id: user.id, email };
}

/** Fills in and sends the sign-in form, which has to be open. */
export async function signIn(page: Page, email: string, password: string) {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("main").locator('button[type="submit"]').click();
}

type Limit = {
  tries: number;
  /** How long a stretch is. Cloudflare has only these two. */
  seconds: 10 | 60;
  refusal: string;
  attempt: () => Promise<void>;
  /** Runs while the attempts on `page` are refused. */
  whileRefused?: () => Promise<void>;
};

/** Checks that exactly `tries` attempts are allowed, and when the next one is. */
export async function expectLimit(page: Page, limit: Limit) {
  // It waits for the clock, for up to half a minute.
  test.slow();
  const refused = async () => {
    const answer = page.waitForResponse((response) => response.request().method() === "POST");
    await limit.attempt();
    return (await (await answer).text()).includes(limit.refusal);
  };

  // Tries are counted per stretch of clock time: 12:00:00 to 12:00:10, and so on. Start with enough
  // time left for all of them, and not in the last 10 seconds of a minute, where both kinds end.
  const second = (Date.now() / 1000) % 60;
  if (second > 45) {
    await page.waitForTimeout((60 - second) * 1000);
  } else if (second % 10 > 5) {
    await page.waitForTimeout((10 - (second % 10)) * 1000);
  }
  for (let number = 1; number <= limit.tries; number++) {
    expect(await refused(), `try ${number} is refused`).toBe(false);
  }
  expect(await refused(), `try ${limit.tries + 1} is refused`).toBe(true);
  await expect(page.getByText(limit.refusal)).toBeVisible();
  await limit.whileRefused?.();

  await page.waitForTimeout(10_000 - (Date.now() % 10_000));
  expect(await refused(), "refused after 10 seconds").toBe(limit.seconds > 10);
}

/**
 * Waits until React has taken over the server's HTML. Before that, typing is lost and buttons do
 * nothing. React marks each element it owns with a `__reactProps$…` key.
 */
async function hydrated(page: Page) {
  await page.waitForFunction(() =>
    [...document.querySelectorAll("a, button, input")].every((element) =>
      Object.keys(element).some((key) => key.startsWith("__reactProps$")),
    ),
  );
}

/** Picks a color or an icon. Its radio is hidden, so this clicks what people see: the label. */
export async function pick(page: Page, name: string) {
  const radio = page.getByRole("radio", { name, exact: true });
  await page.locator("label").filter({ has: radio }).click();
  await expect(radio).toBeChecked();
}

/** The value of a "Spent", "Left", … number on the page. */
export function stat(page: Page, label: string) {
  return page
    .locator("dl > div")
    .filter({ has: page.getByText(label, { exact: true }) })
    .locator("dd");
}

/** The UTC date `offset` days from today, as "YYYY-MM-DD". */
export function day(offset: number) {
  return new Date(Date.now() + offset * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export { expect };
