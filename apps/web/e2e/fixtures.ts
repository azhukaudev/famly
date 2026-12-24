import { expect, test as base } from "@playwright/test";
import type { BrowserContext, Page } from "@playwright/test";
import { z } from "zod";

import { startApp } from "./app.ts";

const signUpResult = z.object({ user: z.object({ id: z.string() }) });

export const PASSWORD = "correct horse";

type Row = Record<string, string | number>;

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
    insert: (rows: ReadonlyArray<readonly [table: string, row: Row]>) => Promise<void>;
  };
};

type WorkerFixtures = { app: Awaited<ReturnType<typeof startApp>> };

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

  // Sign-up is limited per address, so every test comes from its own.
  extraHTTPHeaders: async ({ baseURL }, provide) =>
    provide({
      "cf-connecting-ip": `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 256)).join(".")}`,
      origin: baseURL ?? "",
    }),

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

  otherPage: async ({ browser, errors }, provide) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    prepare(page, errors);
    await provide(page);
    await context.close();
  },

  user: async ({ context }, provide) => provide(await signUp(context, "Test")),

  family: async ({ app, user }, provide) => {
    const id = crypto.randomUUID();
    const invite_code = id.slice(0, 8).toUpperCase();
    const insert = async (rows: ReadonlyArray<readonly [string, Row]>) => {
      await app.db.batch(
        rows.map(([table, row]) => {
          const columns = Object.keys(row);
          const values = columns.map(() => "?").join(", ");
          return app.db
            .prepare(`insert into ${table} (${columns.join(", ")}) values (${values})`)
            .bind(...Object.values(row));
        }),
      );
    };
    await insert([
      ["family", { id, name: "Test family", currency: "EUR", invite_code }],
      ["family_member", { user_id: user.id, family_id: id }],
    ]);
    await provide({ id, insert });
  },
});

/** Collects the page's errors, and makes `goto` wait until the page can be used. */
function prepare(page: Page, errors: Array<string>) {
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
