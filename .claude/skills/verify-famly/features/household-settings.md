# Household settings

The Household page holds the household's name, color and icon, its invite code, and the list of members. Anyone in the household can change its name, color and icon. You see that in the header at once, the others when they next open a page.

## Sub-features

- `household-rename` changes the name, and refuses an empty one.
- `household-look` changes the color and the icon.
- `household-currency` shows the currency, which can't be changed.
- `household-code` copies the invite code.
- `household-members` lists everyone, with their picture and email, and marks you.

## How to get to it (user POV)

- Choose the round picture at the top right, then `Household`. There is no other link to it.

## Driving it with famly.ts

Preconditions:

- `famly.ts doctor <run>` says `READY`.
- The first step makes a new household called Test household, with one member called Test.

- **Open.** Choose your picture, then `Household`. The page has the name, the currency, which is locked, and you as the only member.

  ```js
  await newHousehold();
  await page.goto("/");
  await page.getByRole("button", { name: "Test", exact: true }).click();
  await page.getByRole("menuitem", { name: "Household" }).click();
  await expect(page).toHaveURL("/household");
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue(
    "Test household"
  );
  await expect(page.getByLabel("Currency")).toHaveValue("EUR");
  await expect(page.getByLabel("Currency")).toBeDisabled();
  const members = page.locator("main").getByRole("listitem");
  await expect(members).toHaveCount(1);
  await expect(members).toContainText("Test (you)");
  await expect(members).toContainText(household.email);
  await shot("household-before");
  ```

- **Empty name.** Clear the name and save. The page asks for one, and the old name stays.

  ```js
  await page.getByLabel("Name", { exact: true }).fill(" ");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Enter a household name")).toBeVisible();
  await shot("empty-name");
  expect(
    await sql("select name from household where id = ?", household.id)
  ).toEqual([{ name: "Test household" }]);
  ```

- **New name and look.** Name it The Foxes, with spaces around it, in orange with a rocket. The spaces are cut. The button says `Saved`, and the header follows without opening the page again.

  ```js
  await page.getByLabel("Name", { exact: true }).fill("  The Foxes  ");
  await pick(page, "#f97316");
  await pick(page, "rocket");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Saved" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Household / })).toHaveText(
    "The Foxes"
  );
  await shot("household-after");
  expect(
    await sql(
      "select name, color, icon, currency from household where id = ?",
      household.id
    )
  ).toEqual([
    { name: "The Foxes", color: "#f97316", icon: "rocket", currency: "EUR" },
  ]);
  ```

- **Still there later.** Open the page again. It has the new name and look.

  ```js
  await page.goto("/household");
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
    await sql("select invite_code from household where id = ?", household.id)
  ).toEqual([{ invite_code: code }]);
  ```

- **Seen by another member.** A second person joins with the code. Their header has the new name.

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
  await robin.getByRole("button", { name: "Join household" }).click();
  await expect(robin.getByRole("button", { name: /^Household / })).toHaveText(
    "The Foxes"
  );
  await shot("seen-by-robin", robin);
  ```

- **Changed by another member.** Robin renames the household. You see it after opening a page again.

  ```js
  const robin = await person("Robin");
  await robin.getByRole("button", { name: "Robin" }).click();
  await robin.getByRole("menuitem", { name: "Household" }).click();
  await robin.getByLabel("Name", { exact: true }).fill("The Otters");
  await robin.getByRole("button", { name: "Save", exact: true }).click();
  await expect(robin.getByRole("button", { name: /^Household / })).toHaveText(
    "The Otters"
  );
  await page.goto("/household");
  await expect(page.getByRole("button", { name: /^Household / })).toHaveText(
    "The Otters"
  );
  ```

- **Proof.** Both people are in the list, first the one who came first. Only you are marked.

  ```js
  const members = page.locator("main").getByRole("listitem");
  await expect(members).toHaveText([/^Test \(you\)/, /^Robin(?! \(you\))/]);
  expect(
    await sql(
      "select user_id from household_member where household_id = ?",
      household.id
    )
  ).toHaveLength(2);
  return await shot("two-members");
  ```

## Gotchas

- Copying shows a check mark for 1.5 seconds and no text. For a screen reader the button is called `Copied invite code …` then, so `Copy invite code` doesn't find it. Check the clipboard too.
- `Saved` turns back into `Save` after 1.5 seconds. Check it right after the click, or check the header.
- The page is about the household that's open. The list in the header opens another one, but doesn't lead to this page. See [Sidebar and header](./sidebar.md).
- `getByRole("listitem")` also finds the sidebar's rows. Look inside `main` for members.
- A failed save says why above the button, like `You need to sign in.` when the session has ended. When only the answer got lost, the new name is saved anyway. The next `Save` sends that field again, also when you typed the old name back.
- `Save` saves only what you changed. After it, the page also shows what someone else changed meanwhile. That works without a change of your own too. The members don't follow a save. They do when you come back to the browser tab, load the page again, or come back from another page. Choosing `Household` in the menu while you're on the page changes only the header.
- The name stops at 60 characters.
- What is chosen can be read from the radios. How it looks is only visible in the `shot`. The round picture next to the name changes before saving; the one in the header only after.
- Members can't leave or be removed, and the code can't be changed. Nothing on the page does that.
- Creating the first household and joining one are in [Account and household](./account-and-household.md).
