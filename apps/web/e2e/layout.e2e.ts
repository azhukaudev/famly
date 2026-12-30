import type { Page } from "@playwright/test";

import { expect, householdMenu, test } from "./app.fixture.ts";

const userMenu = (page: Page) =>
  page.getByRole("button", { name: "Test", exact: true });

const LONG = "The household with the longest name anyone could ever type in";

const placeOf = async (page: Page) => {
  const select = await householdMenu(page).boundingBox();
  const user = await userMenu(page).boundingBox();
  const right = await page.evaluate(() => document.body.clientWidth);

  return { select, user, right };
};

test.describe("the header", () => {
  for (const [device, width] of [
    ["computer", 1280],
    ["small phone", 320],
  ] as const) {
    test.describe(device, () => {
      test("has the household on the left and the user on the right", async ({
        page,
        household: _,
      }) => {
        await page.setViewportSize({ width, height: 800 });
        await page.goto("/household");
        await page.getByLabel("Name", { exact: true }).fill(LONG.slice(0, 60));
        await page.getByRole("button", { name: "Save", exact: true }).click();
        await expect(householdMenu(page)).toHaveText(LONG.slice(0, 60));

        await page.goto("/");
        await expect(householdMenu(page)).toBeVisible();
        const { select, user, right } = await placeOf(page);
        expect(select?.x).toBeLessThan(right / 2);
        expect((select?.x ?? 0) + (select?.width ?? 0)).toBeLessThanOrEqual(
          user?.x ?? 0
        );
        expect(right - (user?.x ?? 0) - (user?.width ?? 0)).toBe(16);
      });
    });
  }

  test("the user's menu leads to the profile and the household", async ({
    page,
    household: _,
  }) => {
    await page.goto("/");
    await userMenu(page).click();
    await page.getByRole("menuitem", { name: "Profile" }).click();
    await expect(page).toHaveURL("/profile");

    await userMenu(page).click();
    await page.getByRole("menuitem", { name: "Household" }).click();
    await expect(page).toHaveURL("/household");
  });
});

test.describe("the sidebar", () => {
  test("has the app's name, which leads to Overview", async ({
    page,
    household: _,
  }) => {
    await page.goto("/transactions");
    await page.getByRole("link", { name: "Famly" }).click();
    await expect(page).toHaveURL("/");
  });
});
