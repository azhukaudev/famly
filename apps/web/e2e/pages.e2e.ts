/// <reference types="node" />
import { readFileSync } from "node:fs";

import type { Page } from "@playwright/test";

import { day, expect, test } from "./fixtures.ts";

// Opens every page. They are read from the route tree, so a new one is covered from the start.

const SIGNED_OUT = new Set(["/sign-in", "/sign-up"]);
const WITHOUT_FAMILY = new Set(["/onboarding"]);

function pagePaths() {
  const tree = readFileSync(new URL("../src/routeTree.gen.ts", import.meta.url), "utf8");
  const union = /fullPaths:([^\n]*(?:\n\s+\|[^\n]*)+)/.exec(tree)?.[1] ?? "";
  const paths = [...union.matchAll(/'([^']+)'/g)].map(([, path = ""]) => path);
  // "/periods/" is the same page as "/periods".
  return paths.filter((path) => !path.startsWith("/api/") && (path === "/" || !path.endsWith("/")));
}

const id = () => crypto.randomUUID();

/** Fails when the page, or a table on it, is wider than the narrowest phone. */
async function expectToFitPhone(page: Page) {
  await page.setViewportSize({ width: 320, height: 640 });
  const tooWide = () =>
    page
      .locator("html, [data-slot=table-container]")
      .evaluateAll((all) => all.filter((item) => item.scrollWidth > item.clientWidth).length);
  await expect.poll(tooWide, "too wide for a phone").toBe(0);
}

const pages = pagePaths();

test("the route tree has pages", () => {
  expect(pages).toContain("/");
});

for (const path of pages.filter((page) => SIGNED_OUT.has(page))) {
  test(`${path} opens`, async ({ page }) => {
    expect((await page.goto(path))?.status()).toBe(200);
    await expect(page).toHaveURL(path);
    await expect(page.getByRole("main")).toBeVisible();
    await expectToFitPhone(page);
  });
}

for (const path of pages.filter((page) => WITHOUT_FAMILY.has(page))) {
  test(`${path} opens`, async ({ page, user: _ }) => {
    expect((await page.goto(path))?.status()).toBe(200);
    await expect(page).toHaveURL(path);
    await expect(page.getByRole("main")).toBeVisible();
    await expectToFitPhone(page);
  });
}

for (const path of pages.filter((page) => !SIGNED_OUT.has(page) && !WITHOUT_FAMILY.has(page))) {
  test(`${path} opens`, async ({ page, family }) => {
    const family_id = family.id;
    const period_id = id();
    const category_id = id();
    // A bit of everything, so pages show their content and not only empty states.
    await family.insert([
      ["period", { id: period_id, family_id, start_date: day(-10), end_date: day(20) }],
      ["category", { id: category_id, family_id, name: "Food", color: "#22c55e", icon: "coffee" }],
      ["period_limit", { period_id, category_id, amount: 50_000 }],
      ["bill", { id: id(), family_id, name: "Rent", amount: 90_000 }],
      ["income", { id: id(), family_id, amount: 300_000, date: day(-10) }],
      ["spend", { id: id(), family_id, category_id, amount: 4000, date: day(-3) }],
      ["spend", { id: id(), family_id, amount: 1500, date: day(0) }],
    ]);

    const url = path.replace("$periodId", period_id);
    expect(url, "a new $param needs a value here").not.toContain("$");

    expect((await page.goto(url))?.status()).toBe(200);
    await expect(page).toHaveURL(url);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectToFitPhone(page);
  });
}

test("long names and big amounts fit a phone on every page", async ({
  page,
  family,
  app,
  user,
}) => {
  const family_id = family.id;
  const period_id = id();
  const category_id = id();
  const amount = 1_000_000_000_000;
  const word = "Donaudampfschifffahrtsgesellschaftskapitaen";
  const long = `Anna ${word}`;
  await app.db.prepare("update user set name = ? where id = ?").bind(long, user.id).run();
  const added = { family_id, amount, note: long, created_by_id: user.id };
  await family.insert([
    ["period", { id: period_id, family_id, name: long, start_date: day(-10), end_date: day(20) }],
    ["category", { id: category_id, family_id, name: word.slice(0, 40) }],
    ["period_limit", { period_id, category_id, amount: amount / 2 }],
    ["bill", { id: id(), family_id, name: long, category_id, amount }],
    ["income", { id: id(), date: day(-3), ...added }],
    ["spend", { id: id(), date: day(-3), category_id, ...added }],
  ]);

  for (const path of pages.filter((page) => !SIGNED_OUT.has(page) && !WITHOUT_FAMILY.has(page))) {
    await test.step(path, async () => {
      await page.goto(path.replace("$periodId", period_id));
      await expectToFitPhone(page);
      // A name must not lie over a button. `trial` checks the tap without doing it.
      for (const button of await page.getByRole("main").getByRole("button").all()) {
        if (await button.isEnabled()) {
          await button.click({ trial: true });
        }
      }
    });
  }
});
