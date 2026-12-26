import type { Locator } from "@playwright/test";

import { day, expect, test } from "./fixtures.ts";

// What works differently on a phone: lists instead of tables, the menu, and dialogs next to the
// keyboard. pages.e2e.ts checks that every page is narrow enough.

test.use({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true });

test("reads, changes and deletes a spend", async ({ page, family }) => {
  await family.insert([
    [
      "spend",
      {
        id: crypto.randomUUID(),
        family_id: family.id,
        amount: 1250,
        date: day(0),
        note: "A long note about cheese, crackers and everything else for the party",
      },
    ],
  ]);
  await page.goto("/spends");
  await expect(page.getByText("€12.50")).toBeInViewport({ ratio: 1 });

  const edit = page.getByRole("button", { name: "Edit spend" });
  await expect(edit).toBeInViewport({ ratio: 1 });
  const box = await edit.boundingBox();
  expect(Math.min(box?.width ?? 0, box?.height ?? 0), "big enough for a finger").toBe(44);
  await edit.tap();
  await page.getByLabel("Amount (EUR)").fill("13");
  await page.getByRole("button", { name: "Save" }).tap();
  await expect(page.getByText("€13.00")).toBeInViewport({ ratio: 1 });

  await page.getByRole("button", { name: "Delete spend" }).tap();
  await page.getByRole("button", { name: "Delete", exact: true }).tap();
  await expect(page.getByText("No spends yet.")).toBeVisible();
});

test("scrolls a dialog that is taller than the screen", async ({ page, family: _ }) => {
  await page.goto("/spends");
  await page.getByRole("button", { name: "Add spend" }).tap();
  const dialog = page.getByRole("dialog");
  const amount = dialog.getByLabel("Amount (EUR)");
  await amount.fill("5");
  const note = dialog.getByLabel("Note");
  await note.focus();
  // About what the keyboard of a phone leaves.
  await page.setViewportSize({ width: 390, height: 370 });
  await expect(dialog).toBeInViewport({ ratio: 1 });
  // The field that is being filled in stays in view.
  await expect(note).toBeInViewport({ ratio: 1 });
  await dialog.getByRole("button", { name: "Add spend" }).tap();
  await expect(page.getByText("€5.00")).toBeVisible();
});

test("going back closes the menu", async ({ page, family: _ }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Toggle Sidebar" }).tap();
  const menu = page.getByRole("dialog", { name: "Sidebar" });
  await menu.getByRole("link", { name: "Bills" }).tap();
  await expect(page).toHaveURL("/bills");
  await expect(menu).toBeHidden();

  await page.getByRole("button", { name: "Toggle Sidebar" }).tap();
  await expect(menu).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL("/");
  await expect(menu).toBeHidden();
});

test("going back to another filter closes the menu", async ({ page, family }) => {
  await family.insert([
    ["spend", { id: crypto.randomUUID(), family_id: family.id, amount: 1250, date: day(0) }],
  ]);
  await page.goto(`/spends?date=${day(0)}`);
  await page.getByRole("link", { name: /show all spends/ }).tap();
  await expect(page).toHaveURL("/spends");
  await page.getByRole("button", { name: "Toggle Sidebar" }).tap();
  const menu = page.getByRole("dialog", { name: "Sidebar" });
  await expect(menu).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/date=/);
  await expect(menu).toBeHidden();
});

/** The shorter side of something to tap. */
async function tapSize(target: Locator) {
  // Not `boundingBox`: a dialog is still growing while it opens.
  return target.evaluate((element: HTMLElement) =>
    Math.min(element.offsetWidth, element.offsetHeight),
  );
}

test.describe("on the narrowest phone", () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test("small things are big enough for a finger", async ({ page, family }) => {
    await family.insert([
      ["spend", { id: crypto.randomUUID(), family_id: family.id, amount: 1250, date: day(0) }],
    ]);
    await page.goto("/");
    expect(await tapSize(page.getByRole("link", { name: /€12\.50/ }))).toBeGreaterThanOrEqual(44);
    await page.goto("/categories");
    await page.getByRole("button", { name: "Add category" }).tap();
    expect(await tapSize(page.getByTitle("house", { exact: true }))).toBeGreaterThanOrEqual(44);
    await page.context().clearCookies();
    await page.goto("/sign-in");
    const signUp = page.getByRole("link", { name: "Create an account" });
    expect(await tapSize(signUp)).toBeGreaterThanOrEqual(44);
  });

  test("lists and questions with long names stay on the screen", async ({ page, family }) => {
    await family.insert([
      [
        "category",
        {
          id: crypto.randomUUID(),
          family_id: family.id,
          name: "Lebensmittelgeschäftseinkäufeliste",
        },
      ],
      [
        "period",
        {
          id: crypto.randomUUID(),
          family_id: family.id,
          name: "Summer holidays in Italy and France",
          start_date: day(-3),
          end_date: day(9),
        },
      ],
    ]);
    await page.goto("/spends");
    await page.getByRole("button", { name: "Add spend" }).tap();
    await page.getByRole("combobox", { name: "Category" }).tap();
    await expect(page.getByRole("listbox")).toBeInViewport({ ratio: 1 });

    await page.goto("/categories");
    await page.getByRole("button", { name: /^Delete/ }).tap();
    const question = page.getByRole("alertdialog");
    await expect(question).toBeInViewport({ ratio: 1 });
    await expect(question.getByRole("button", { name: "Delete" })).toBeInViewport({ ratio: 1 });

    await page.goto("/periods");
    const badge = page.getByText("Current", { exact: true });
    expect((await badge.boundingBox())?.height, "one line").toBeLessThan(25);
  });
});

test.describe("on its side", () => {
  test.use({ viewport: { width: 844, height: 390 } });

  test("the folded sidebar opens pages", async ({ page, family: _ }) => {
    await page.goto("/");
    await page.getByRole("main").getByRole("button", { name: "Toggle Sidebar" }).tap();
    const periods = page.getByRole("link", { name: "Periods" });
    // Folded all the way, and still as wide as a finger.
    await expect(periods).toHaveCSS("width", "44px");
    await periods.tap();
    await expect(page).toHaveURL("/periods");
  });
});
