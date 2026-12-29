# Sidebar

The sidebar leads to every page, and to your own menu at the bottom. On a computer it can be folded to a strip of icons. On a phone it is hidden, and opens over the page.

## Sub-features

- `sidebar-fold` folds it to icons and back, and remembers that for 7 days.
- `sidebar-tooltip` names the icon of a page while it's folded. Your own menu has no name then.
- `sidebar-phone` opens it as a menu, and closes it again.

## How to get to it (user POV)

- Choose `Toggle Sidebar`, the button at the top left of every page.
- Press Ctrl+B, or Cmd+B on a Mac.
- On a computer, choose the thin strip at the sidebar's edge.
- On a phone, close it by choosing a page, tapping beside it, or pressing Escape.

## Driving it with famly.ts

Preconditions:

- `famly.ts doctor <run>` says `READY`.
- The first step makes a new household. The window has the size of a computer then.

- **Fold.** Choose `Toggle Sidebar`. Only icons stay. Point at one: its name appears. The link still works.

  ```js
  await newHousehold();
  await page.goto("/");
  const bills = page.getByRole("link", { name: "Bills", exact: true });
  const width = async () => (await bills.boundingBox())?.width ?? 0;
  await expect.poll(width).toBeGreaterThan(150);
  await page
    .getByRole("main")
    .getByRole("button", { name: "Toggle Sidebar" })
    .click();
  await expect.poll(width).toBeLessThan(50);
  await bills.hover();
  await expect(page.getByRole("tooltip")).toHaveText("Bills");
  await shot("folded");
  await bills.click();
  await expect(page).toHaveURL("/bills");
  ```

- **Remembered.** Load the page again: it's still folded. Ctrl+B unfolds it, and the strip at the edge folds and unfolds it too.

  ```js
  await page.reload();
  const bills = page.getByRole("link", { name: "Bills", exact: true });
  const width = async () => (await bills.boundingBox())?.width ?? 0;
  await expect.poll(width).toBeLessThan(50);
  await page.keyboard.press("Control+b");
  await expect.poll(width).toBeGreaterThan(150);
  const edge = page.getByRole("button", { name: "Toggle Sidebar" }).first();
  await edge.click();
  await expect.poll(width).toBeLessThan(50);
  await edge.click();
  await expect.poll(width).toBeGreaterThan(150);
  await shot("unfolded");
  ```

- **On a phone.** The links are hidden. Open the menu and choose Bills: the page opens and the menu closes.

  ```js
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(
    page.getByRole("link", { name: "Bills", exact: true })
  ).toBeHidden();
  await page.getByRole("button", { name: "Toggle Sidebar" }).click();
  const menu = page.getByRole("dialog", { name: "Sidebar" });
  const bills = menu.getByRole("link", { name: "Bills", exact: true });
  // Waits until the menu has slid in.
  await bills.click({ trial: true });
  await shot("phone-menu");
  await bills.click();
  await expect(page).toHaveURL("/bills");
  await expect(menu).toBeHidden();
  ```

- **Close it.** Escape closes the menu, and so does a tap beside it. The page stays the same.

  ```js
  const toggle = page.getByRole("button", { name: "Toggle Sidebar" });
  const menu = page.getByRole("dialog", { name: "Sidebar" });
  await toggle.click();
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await toggle.click();
  // Waits until the menu has slid in.
  await menu
    .getByRole("link", { name: "Bills", exact: true })
    .click({ trial: true });
  await page.mouse.click(370, 400);
  await expect(menu).toBeHidden();
  await expect(page).toHaveURL("/bills");
  ```

- **Proof.** Your own menu is inside it. Choose `Household` there: the page opens and the menu closes.

  ```js
  await page.getByRole("button", { name: "Toggle Sidebar" }).click();
  const menu = page.getByRole("dialog", { name: "Sidebar" });
  await menu.getByRole("button", { name: "Test" }).click();
  await page.getByRole("menuitem", { name: "Household" }).click();
  await expect(page).toHaveURL("/household");
  await expect(menu).toBeHidden();
  return await shot("phone-household");
  ```

## Gotchas

- The size of the window stays for later steps, until `newHousehold()` or `signedOut()` makes it a computer again.
- Move the mouse away from an icon in steps (`page.mouse.move(700, 600, { steps: 15 })`). After one jump its name stays until the mouse moves again.
- A tap beside the menu does nothing while the menu is only just appearing.
- It's a phone under 768 pixels wide. A tablet, or a large phone on its side, has the sidebar that folds.
- On a computer two buttons are called `Toggle Sidebar`. The one in `main` is the button, the other is the strip at the edge.
- The menu slides in. A `shot` taken before that shows only the dark page, though the menu already counts as visible.
- While the phone menu is open, the page behind it can't be found by role.
- Folding takes a moment, so wait for the width with `expect.poll`.
- Folded or not belongs to the browser, not the person. `newHousehold()` and `signedOut()` forget it. The phone menu always starts closed.
