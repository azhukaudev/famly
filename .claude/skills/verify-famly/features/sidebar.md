# Sidebar

The sidebar leads to every page, and to your own menu at the bottom. On a computer it can be folded to a strip of icons. On a phone it is hidden, and opens over the page. A phone on its side and a tablet are wide enough for the one that folds.

## Sub-features

- `sidebar-fold` folds it to icons and back, and remembers that.
- `sidebar-tooltip` names an icon while it's folded.
- `sidebar-phone` opens it as a menu, and closes it again.
- `sidebar-touch` folds it on a wide touch screen, with icons as big as a finger.

## How to get to it (user POV)

- Choose `Toggle Sidebar`, the button at the top left of every page.
- Press Ctrl+B, or Cmd+B on a Mac.
- With a mouse, choose the thin strip at the sidebar's edge.
- On a phone, close it by choosing a page, tapping beside it, going back, or pressing Escape.

## Driving it with famly.ts

Preconditions:

- `famly.ts doctor <run>` says `READY`.
- The first step makes a new family. The window has the size of a computer then.

- **Fold.** Choose `Toggle Sidebar`. Only icons stay. Point at one: its name appears. The link still works.

  ```js
  await newFamily();
  await page.goto("/");
  const bills = page.getByRole("link", { name: "Bills", exact: true });
  const width = async () => (await bills.boundingBox())?.width ?? 0;
  await expect.poll(width).toBeGreaterThan(150);
  await page.getByRole("main").getByRole("button", { name: "Toggle Sidebar" }).click();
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
  const mobile = await phone();
  await mobile.goto("/");
  await expect(mobile.getByRole("link", { name: "Bills", exact: true })).toBeHidden();
  await mobile.getByRole("button", { name: "Toggle Sidebar" }).tap();
  const menu = mobile.getByRole("dialog", { name: "Sidebar" });
  const bills = menu.getByRole("link", { name: "Bills", exact: true });
  // Waits until the menu has slid in.
  await bills.tap({ trial: true });
  await shot("phone-menu", mobile);
  await bills.tap();
  await expect(mobile).toHaveURL("/bills");
  await expect(menu).toBeHidden();
  ```

- **Close it.** Escape closes the menu, and so does a tap beside it. The page stays the same.

  ```js
  const mobile = await phone();
  const toggle = mobile.getByRole("button", { name: "Toggle Sidebar" });
  const menu = mobile.getByRole("dialog", { name: "Sidebar" });
  await toggle.tap();
  await expect(menu).toBeVisible();
  await mobile.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await toggle.tap();
  // Waits until the menu has slid in.
  await menu.getByRole("link", { name: "Bills", exact: true }).tap({ trial: true });
  await mobile.touchscreen.tap(370, 400);
  await expect(menu).toBeHidden();
  await expect(mobile).toHaveURL("/bills");
  ```

- **Go back.** Going back opens the page before this one, and closes the menu. That is also so when only the day of Spends changes.

  ```js
  const mobile = await phone();
  const toggle = mobile.getByRole("button", { name: "Toggle Sidebar" });
  const menu = mobile.getByRole("dialog", { name: "Sidebar" });
  await mobile.goto(`/spends?date=${day(0)}`);
  await mobile.getByRole("link", { name: /show all spends/ }).tap();
  await expect(mobile).toHaveURL("/spends");
  await toggle.tap();
  await menu.getByRole("link", { name: "Bills", exact: true }).tap();
  await expect(mobile).toHaveURL("/bills");
  for (const before of ["/spends", `/spends?date=${day(0)}`]) {
    await toggle.tap();
    await expect(menu).toBeVisible();
    await mobile.goBack();
    await expect(mobile).toHaveURL(before);
    await expect(menu).toBeHidden();
  }
  ```

- **On its side.** Turn the phone. The sidebar is next to the page now. Fold it: the icons are as big as a finger, and still open their page.

  ```js
  const mobile = await phone();
  await mobile.setViewportSize({ width: 844, height: 390 });
  await mobile.goto("/");
  // Only one: there is no strip at the edge.
  await mobile.getByRole("button", { name: "Toggle Sidebar" }).tap();
  const periods = mobile.getByRole("link", { name: "Periods" });
  await expect(periods).toHaveCSS("width", "44px");
  await shot("phone-on-its-side", mobile);
  await periods.tap();
  await expect(mobile).toHaveURL("/periods");
  await mobile.setViewportSize({ width: 390, height: 664 });
  ```

- **Proof.** Your own menu is inside it. Choose `Family` there: the page opens and the menu closes.

  ```js
  const mobile = await phone();
  await mobile.getByRole("button", { name: "Toggle Sidebar" }).tap();
  const menu = mobile.getByRole("dialog", { name: "Sidebar" });
  await menu.getByRole("button", { name: "Test" }).tap();
  await mobile.getByRole("menuitem", { name: "Family" }).tap();
  await expect(mobile).toHaveURL("/family");
  await expect(menu).toBeHidden();
  return await shot("phone-family", mobile);
  ```

## Gotchas

- `phone()` gives the same phone in every step, on the page and in the size it was left. `newFamily()` and `signedOut()` take it away.
- A tap beside the menu does nothing while the menu is only just appearing.
- The menu is for windows under 768 pixels wide. From 768 on the sidebar folds, with touch too.
- With touch there is no strip at the edge, and a folded icon doesn't show its name. The folded strip is a bit wider.
- With a mouse two buttons are called `Toggle Sidebar`. The one in `main` is the button, the other is the strip at the edge.
- The menu slides in. A `shot` taken before that shows only the dark page, though the menu already counts as visible.
- While the phone menu is open, the page behind it can't be found by role.
- Folding takes a moment, so wait for the width with `expect.poll`.
- Folded or not belongs to the browser, not the person. `newFamily()` and `signedOut()` forget it. The phone menu always starts closed.
