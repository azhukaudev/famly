/// <reference types="node" />
import { readFileSync } from "node:fs";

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

const pages = pagePaths();

test("the route tree has pages", () => {
  expect(pages).toContain("/");
});

for (const path of pages.filter((page) => SIGNED_OUT.has(page))) {
  test(`${path} opens`, async ({ page }) => {
    expect((await page.goto(path))?.status()).toBe(200);
    await expect(page).toHaveURL(path);
    await expect(page.getByRole("main")).toBeVisible();
  });
}

for (const path of pages.filter((page) => WITHOUT_FAMILY.has(page))) {
  test(`${path} opens`, async ({ page, user: _ }) => {
    expect((await page.goto(path))?.status()).toBe(200);
    await expect(page).toHaveURL(path);
    await expect(page.getByRole("main")).toBeVisible();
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
  });
}

test("files are kept by the browser, and are as safe as pages", async ({ page, request }) => {
  const files: Array<string> = [];
  page.on("request", (sent) => {
    const { pathname } = new URL(sent.url());
    if (pathname.startsWith("/assets/")) {
      files.push(pathname);
    }
  });
  const answer = await page.goto("/sign-in");
  expect(files.length).toBeGreaterThan(0);

  for (const file of files) {
    expect(file, "has a hash, so it never gets other content").toMatch(/-[\w-]{8}\.\w+$/);
  }

  for (const [path, cache] of [
    ...files.map((file) => [file, "public, max-age=31556952, immutable"] as const),
    ["/favicon.svg", "public, max-age=0, must-revalidate"] as const,
  ]) {
    const headers = (await request.get(path)).headers();
    expect(headers["cache-control"], path).toBe(cache);
    for (const name of ["x-content-type-options", "strict-transport-security"]) {
      expect(headers[name], `${name} of ${path}`).toBe(answer?.headers()[name]);
    }
  }
});
