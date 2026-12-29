/// <reference types="node" />
import { readFileSync } from "node:fs";

import { day, expect, test } from "./app.fixture.ts";

const SIGNED_OUT = new Set(["/sign-in", "/sign-up"]);
const WITHOUT_HOUSEHOLD = new Set(["/onboarding"]);

const pagePaths = () => {
  const tree = readFileSync(
    new URL("../src/routeTree.gen.ts", import.meta.url),
    "utf-8"
  );

  const union =
    /fullPaths:(?<union>[^\n]*(?:\n\s+\|[^\n]*)+)/u.exec(tree)?.groups?.union ??
    "";

  const paths = [...union.matchAll(/'(?<path>[^']+)'/gu)].map(
    ({ groups }) => groups?.path ?? ""
  );

  return paths.filter(
    (path) => !path.startsWith("/api/") && (path === "/" || !path.endsWith("/"))
  );
};

const id = () => crypto.randomUUID();

const safety = (headers: Record<string, string> = {}) => ({
  sniffing: headers["x-content-type-options"],
  https: headers["strict-transport-security"],
});

const pages = pagePaths();

test.describe("every page", () => {
  test("the route tree has pages", () => {
    expect(pages).toContain("/");
  });

  for (const path of pages.filter((page) => SIGNED_OUT.has(page))) {
    test.describe(path, () => {
      test("opens", async ({ page }) => {
        const response = await page.goto(path);
        expect(response?.status()).toBe(200);
        await expect(page).toHaveURL(path);
        await expect(page.getByRole("main")).toBeVisible();
      });
    });
  }

  for (const path of pages.filter((page) => WITHOUT_HOUSEHOLD.has(page))) {
    test.describe(path, () => {
      test("opens", async ({ page, user: _ }) => {
        const response = await page.goto(path);
        expect(response?.status()).toBe(200);
        await expect(page).toHaveURL(path);
        await expect(page.getByRole("main")).toBeVisible();
      });
    });
  }

  for (const path of pages.filter(
    (page) => !SIGNED_OUT.has(page) && !WITHOUT_HOUSEHOLD.has(page)
  )) {
    test.describe(path, () => {
      test("opens", async ({ page, household }) => {
        const householdId = household.id;
        const periodId = id();
        const categoryId = id();
        await household.insert([
          [
            "period",
            {
              household_id: householdId,
              id: periodId,
              start_date: day(-10),
              end_date: day(20),
            },
          ],
          [
            "category",
            {
              household_id: householdId,
              id: categoryId,
              name: "Food",
              color: "#22c55e",
              icon: "coffee",
            },
          ],
          [
            "period_limit",
            { period_id: periodId, category_id: categoryId, amount: 50_000 },
          ],
          [
            "bill",
            {
              household_id: householdId,
              id: id(),
              name: "Rent",
              amount: 90_000,
            },
          ],
          [
            "transaction",
            {
              kind: "income",
              household_id: householdId,
              id: id(),
              amount: 300_000,
              date: day(-10),
            },
          ],
          [
            "transaction",
            {
              kind: "spend",
              household_id: householdId,
              category_id: categoryId,
              id: id(),
              amount: 4000,
              date: day(-3),
            },
          ],
          [
            "transaction",
            {
              kind: "spend",
              household_id: householdId,
              id: id(),
              amount: 1500,
              date: day(0),
            },
          ],
        ]);

        const url = path.replace("$periodId", periodId);
        expect(url, "a new $param needs a value here").not.toContain("$");

        const response = await page.goto(url);
        expect(response?.status()).toBe(200);
        await expect(page).toHaveURL(url);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      });
    });
  }

  test("files are kept by the browser, and are as safe as pages", async ({
    page,
    request,
  }) => {
    const files: string[] = [];
    page.on("request", (sent) => {
      const { pathname } = new URL(sent.url());

      if (pathname.startsWith("/assets/")) {
        files.push(pathname);
      }
    });
    const answer = await page.goto("/sign-in");
    expect(files.length).toBeGreaterThan(0);
    expect(
      files.filter((file) => !/-[\w-]{8}\.\w+$/u.test(file)),
      "have no hash, so they could get other content"
    ).toStrictEqual([]);

    const served = await Promise.all(
      [...files, "/favicon.svg"].map(async (path) => {
        const response = await request.get(path);
        const headers = response.headers();

        return { path, cache: headers["cache-control"], ...safety(headers) };
      })
    );

    const asPages = safety(answer?.headers());
    expect(asPages).toStrictEqual({
      sniffing: "nosniff",
      https: "max-age=31536000; includeSubDomains",
    });
    expect(served).toStrictEqual([
      ...files.map((path) => ({
        path,
        cache: "public, max-age=31556952, immutable",
        ...asPages,
      })),
      {
        path: "/favicon.svg",
        cache: "public, max-age=0, must-revalidate",
        ...asPages,
      },
    ]);
  });
});
