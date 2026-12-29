# Sidebar and header

The sidebar has the app's name, which leads to Overview, and links to the pages about money. It marks the one you're on. `Profile`, `Household` and `Add household` are in the header's menus. On a computer it can be folded to a strip of icons. On a phone it is hidden, and opens over the page.

The header stays above every page of a household. Your household is on the left and your picture on the right, which opens your own menu.

## Sub-features

- `sidebar-fold` folds it to icons and back, and remembers that for 7 days.
- `sidebar-tooltip` names the icon of a page while it's folded.
- `sidebar-phone` opens it as a menu, and closes it again.
- `header-household` shows the open household, and opens another one.
- `header-add` creates one more household, or joins one with its code.
- `header-user` opens your own menu: `Profile`, `Household` and `Sign out`.

## How to get to it (user POV)

- Choose `Toggle Sidebar`, the button at the top left. The pages before you have a household don't have it.
- Press Ctrl+B, or Cmd+B on a Mac.
- On a computer, choose the thin strip at the sidebar's edge.
- On a phone, close it by choosing a page, tapping beside it, or pressing Escape.

## Driving it with famly.ts

Preconditions:

- `famly.ts doctor <run>` says `READY`.
- The first step makes a new household. The window has the size of a computer then.

- **Fold.** Choose `Toggle Sidebar`. Only icons stay. Point at one: its name appears. The link still works, and is marked as the page you're on.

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
  await expect(bills).toHaveAttribute("aria-current", "page");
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

- **The app's name.** Choose `Famly` in the menu: Overview opens and the menu closes.

  ```js
  await page.getByRole("button", { name: "Toggle Sidebar" }).click();
  const menu = page.getByRole("dialog", { name: "Sidebar" });
  await menu.getByRole("link", { name: "Famly" }).click();
  await expect(page).toHaveURL("/");
  await expect(menu).toBeHidden();
  ```

- **Add a household.** Choose your household at the top left, then `Add household`. Create The Foxes in yen. It opens, with its own categories and no spends.

  ```js
  await page.getByRole("button", { name: /^Household / }).click();
  await page.getByRole("menuitem", { name: "Add household" }).click();
  await expect(page).toHaveURL("/add-household");
  await page.getByLabel("Household name").fill("The Foxes");
  await page.getByLabel("Currency").click();
  await page.getByRole("option", { name: "JPY · Japanese Yen" }).click();
  await page.getByRole("button", { name: "Create household" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("button", { name: /^Household / })).toHaveText(
    "The Foxes"
  );
  await shot("added");
  ```

- **Two tabs.** Open a second tab and switch it to Test household. A spend added in the first tab still goes to The Foxes, the household on its screen.

  ```js
  await page.goto("/transactions");
  const second = await page.context().newPage();
  await second.goto("/");
  await second.getByRole("button", { name: /^Household / }).click();
  await second.getByRole("menuitemradio", { name: "Test household" }).click();
  await expect(second.getByRole("button", { name: /^Household / })).toHaveText(
    "Test household"
  );
  await page.getByRole("button", { name: "Add transaction" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Amount (JPY)").fill("500");
  await dialog.getByRole("button", { name: "Add spend" }).click();
  await expect(page.getByRole("cell", { name: "¥500" })).toBeVisible();
  expect(
    await sql(
      'select h.name, s.amount from "transaction" s join household h on h.id = s.household_id join household_member m on m.household_id = h.id join user u on u.id = m.user_id where u.email = ?',
      household.email
    )
  ).toEqual([{ name: "The Foxes", amount: 500 }]);
  await second.close();
  ```

- **Next visit.** Load the page again: the household opened last is there, which is Test household. Both are in the list, by name, and the open one is marked.

  ```js
  await page.goto("/transactions");
  const button = page.getByRole("button", { name: /^Household / });
  await expect(button).toHaveText("Test household");
  await expect(page.getByText("No transactions yet.")).toBeVisible();
  await button.click();
  await expect(page.getByRole("menuitemradio")).toHaveText([
    "Test household",
    "The Foxes",
  ]);
  await expect(
    page.getByRole("menuitemradio", { name: "Test household" })
  ).toBeChecked();
  await shot("households");
  await page.keyboard.press("Escape");
  ```

- **Proof.** Your picture is at the top right on a phone too. Choose `Household` in its menu: the page opens.

  ```js
  await page.getByRole("button", { name: "Test", exact: true }).click();
  await expect(page.getByRole("menuitem")).toHaveText([
    "Profile",
    "Household",
    "Sign out",
  ]);
  await shot("user-menu");
  await page.getByRole("menuitem", { name: "Household" }).click();
  await expect(page).toHaveURL("/household");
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
- Opening a household loads a new page, always Overview. Going back from there loads the earlier page again, in the household opened last.
- Choosing the household that is already open closes the menu and nothing else. It still opens next time, whatever another tab opened before.
- A page keeps the household it was loaded with, also after an error, and names it in every request (`x-household`). A page that is only loading gets the one its person opened last, on any device.
- When someone else signs in in a second tab, the first tab follows at the next click. It keeps its household when they are in it too. Otherwise it loads a new page, with the household they opened last, or onboarding when they have none.
- When a switch fails, the menu stays open and says why. Without a connection it says nothing: its rows are off, and the household opens once the connection is back.
- The household's button has `Household` in front of its name, for screen readers. Without `exact: true`, `Test` finds it too.
- Nobody can leave a household or delete it.
- Folded or not belongs to the browser, not the person. `newHousehold()` and `signedOut()` forget it. The phone menu always starts closed.
