import { expect, householdMenu, switchTo, test } from "./app.fixture.ts";
import { addHousehold } from "./app.ts";

const KEEP_PAGES_FOR_THE_BACK_BUTTON = {
  ignoreDefaultArgs: ["--disable-back-forward-cache"],
};

test.use({
  channel: "chromium",
  launchOptions: KEEP_PAGES_FOR_THE_BACK_BUTTON,
});

test.describe("going back", () => {
  test("to a page from before a switch leaves the household menu usable", async ({
    page,
    app,
    user,
    household: _,
  }) => {
    await addHousehold(app, user.id, { name: "The Foxes" });
    await page.goto("/bills");
    await switchTo(page, "Test household");
    await page.evaluate(() => {
      setTimeout(() => {
        window.history.back();
      }, 0);
    });
    await expect(page).toHaveURL("/bills");
    await switchTo(page, "The Foxes");
    await expect(householdMenu(page)).toHaveText("The Foxes");
  });
});
