# Family settings

The Family page holds the family's name, color and icon, its invite code, and the list of members. Anyone in the family can change its name, color and icon. You see that in the sidebar at once, the others when they next open a page.

## Sub-features

- `family-rename` changes the name, and refuses an empty one.
- `family-look` changes the color and the icon.
- `family-currency` shows the currency, which can't be changed.
- `family-code` copies the invite code.
- `family-members` lists everyone, with their email, and marks you.

## How to get to it (user POV)

- Choose your own name at the bottom of the sidebar, then `Family`. There is no other link to it.

## Driving it with famly.ts

Preconditions:

- `famly.ts doctor <run>` says `READY`.
- The first step makes a new family called Test family, with one member called Test.

- **Open.** Choose your name, then `Family`. The page has the name, the currency, which is locked, and you as the only member.

  ```js
  await newFamily();
  await page.goto("/");
  await page.getByRole("button", { name: "Test" }).click();
  await page.getByRole("menuitem", { name: "Family" }).click();
  await expect(page).toHaveURL("/family");
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue(
    "Test family"
  );
  await expect(page.getByLabel("Currency")).toHaveValue("EUR");
  await expect(page.getByLabel("Currency")).toBeDisabled();
  const members = page.locator("main").getByRole("listitem");
  await expect(members).toHaveCount(1);
  await expect(members).toContainText("Test (you)");
  await expect(members).toContainText(family.email);
  await shot("family-before");
  ```

- **Empty name.** Clear the name and save. The page asks for one, and the old name stays.

  ```js
  await page.getByLabel("Name", { exact: true }).fill(" ");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Enter a family name")).toBeVisible();
  await shot("empty-name");
  expect(await sql("select name from family where id = ?", family.id)).toEqual([
    { name: "Test family" },
  ]);
  ```

- **New name and look.** Name it The Foxes, with spaces around it, in orange with a rocket. The spaces are cut. The button says `Saved`, and the sidebar follows without opening the page again.

  ```js
  await page.getByLabel("Name", { exact: true }).fill("  The Foxes  ");
  await pick(page, "#f97316");
  await pick(page, "rocket");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Saved" })).toBeVisible();
  await expect(page.getByRole("link", { name: "The Foxes" })).toBeVisible();
  await shot("family-after");
  expect(
    await sql(
      "select name, color, icon, currency from family where id = ?",
      family.id
    )
  ).toEqual([
    { name: "The Foxes", color: "#f97316", icon: "rocket", currency: "EUR" },
  ]);
  ```

- **Still there later.** Open the page again. It has the new name and look.

  ```js
  await page.goto("/family");
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue(
    "The Foxes"
  );
  await expect(page.getByRole("radio", { name: "#f97316" })).toBeChecked();
  await expect(page.getByRole("radio", { name: "rocket" })).toBeChecked();
  ```

- **Copy the code.** Choose the invite code. The clipboard has the same code as the button and the database.

  ```js
  const button = page.getByRole("button", { name: "Copy invite code" });
  await button.click();
  const code = await page.evaluate(() => navigator.clipboard.readText());
  await expect(button).toHaveText(code);
  expect(
    await sql("select invite_code from family where id = ?", family.id)
  ).toEqual([{ invite_code: code }]);
  ```

- **Seen by another member.** A second person joins with the code. Their sidebar has the new name.

  ```js
  const code = await page
    .getByRole("button", { name: "Copy invite code" })
    .textContent();
  const robin = await person("Robin");
  await robin.goto("/sign-up");
  await robin.getByLabel("Name").fill("Robin");
  await robin.getByLabel("Email").fill(`${id()}@example.com`);
  await robin.getByLabel("Password").fill(PASSWORD);
  await robin.getByRole("button", { name: "Create account" }).click();
  await expect(robin).toHaveURL("/onboarding");
  await robin.getByLabel("Invite code").fill(code);
  await robin.getByRole("button", { name: "Join family" }).click();
  await expect(robin.getByRole("link", { name: "The Foxes" })).toBeVisible();
  await shot("seen-by-robin", robin);
  ```

- **Changed by another member.** Robin renames the family. You see it after opening a page again.

  ```js
  const robin = await person("Robin");
  await robin.getByRole("button", { name: "Robin" }).click();
  await robin.getByRole("menuitem", { name: "Family" }).click();
  await robin.getByLabel("Name", { exact: true }).fill("The Otters");
  await robin.getByRole("button", { name: "Save", exact: true }).click();
  await expect(robin.getByRole("link", { name: "The Otters" })).toBeVisible();
  await page.goto("/family");
  await expect(page.getByRole("link", { name: "The Otters" })).toBeVisible();
  ```

- **Proof.** Both people are in the list, first the one who came first. Only you are marked.

  ```js
  const members = page.locator("main").getByRole("listitem");
  await expect(members).toHaveText([/^Test \(you\)/, /^Robin(?! \(you\))/]);
  expect(
    await sql(
      "select user_id from family_member where family_id = ?",
      family.id
    )
  ).toHaveLength(2);
  return await shot("two-members");
  ```

## Gotchas

- Copying shows a check mark for 1.5 seconds and no text. Check the clipboard.
- `Saved` turns back into `Save` after 1.5 seconds. Check it right after the click, or check the sidebar.
- The family's name in the sidebar is a link to Overview, not to this page.
- `getByRole("listitem")` also finds the sidebar's rows. Look inside `main` for members.
- A failed save says why above the button, like `You need to sign in.` when the session has ended. When only the answer got lost, the new name is saved anyway. The next `Save` sends that field again, also when you typed the old name back.
- `Save` saves only what you changed. After it, the page also shows what someone else changed meanwhile. That works without a change of your own too. The members don't follow: open the page again for those.
- The name stops at 60 characters.
- What is chosen can be read from the radios. How it looks is only visible in the `shot`. The round picture next to the name changes before saving; the one in the sidebar only after.
- Members can't leave or be removed, and the code can't be changed. Nothing on the page does that.
- Creating and joining a family are in [Account and family](./account-and-family.md).
