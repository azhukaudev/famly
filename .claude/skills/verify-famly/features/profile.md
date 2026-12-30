# Profile

The Profile page is about one person: their name, color and icon, and their password. The name, with its color and icon, shows in the list of members, and as `Added by` on their spends and incomes. The email is shown but can't be changed.

## Sub-features

- `profile-name` changes the name, and refuses an empty one.
- `profile-look` changes the color and the icon.
- `profile-email` shows the email, locked.
- `profile-password` changes the password after asking for the current one.
- `profile-sign-out-others` signs out the person's other browsers when the password changes.

## How to get to it (user POV)

- Choose the round picture at the top right, then `Profile`. There is no other link to it.

## Driving it with famly.ts

Preconditions:

- `famly.ts doctor <run>` says `READY`.
- The first step makes a new person called Test, alone in a new household.

- **Leave a trace.** Add a spend of 10 first, to see later whether its name follows. It is by Test.

  ```js
  await newHousehold();
  await page.goto("/transactions");
  await page.getByRole("button", { name: "Add transaction" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Amount (EUR)").fill("10");
  await dialog.getByRole("button", { name: "Add spend" }).click();
  await expect(
    page.getByRole("row").filter({ hasText: "€10.00" })
  ).toContainText("Test");
  await shot("spend-by-test");
  ```

- **Open.** Choose your picture, then `Profile`. It has your name, and your email, which is locked.

  ```js
  await page.getByRole("button", { name: "Test", exact: true }).click();
  await page.getByRole("menuitem", { name: "Profile" }).click();
  await expect(page).toHaveURL("/profile");
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue("Test");
  await expect(page.getByLabel("Email")).toHaveValue(household.email);
  await expect(page.getByLabel("Email")).toBeDisabled();
  ```

- **Empty name.** Clear the name and save. The page asks for one, and the old name stays.

  ```js
  await page.getByLabel("Name", { exact: true }).fill(" ");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Enter your name")).toBeVisible();
  await shot("empty-name");
  expect(
    await sql("select name from user where email = ?", household.email)
  ).toEqual([{ name: "Test" }]);
  ```

- **New name and look.** Change it to Robin, with spaces around it, in pink with a cat. The spaces are cut. The button says `Saved`, and the picture in the header follows.

  ```js
  await page.getByLabel("Name", { exact: true }).fill("  Robin  ");
  await pick(page, "#ec4899");
  await pick(page, "cat");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Saved" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Robin" })).toBeVisible();
  await shot("new-name");
  expect(
    await sql(
      "select name, color, icon from user where email = ?",
      household.email
    )
  ).toEqual([{ name: "Robin", color: "#ec4899", icon: "cat" }]);
  ```

- **Everywhere else.** The spend from before and the list of members say Robin. The Profile page still has the look when it's opened again.

  ```js
  await page.getByRole("link", { name: "Transactions" }).click();
  await expect(
    page.getByRole("row").filter({ hasText: "€10.00" })
  ).toContainText("Robin");
  await shot("spend-by-robin");
  await page.getByRole("button", { name: "Robin" }).click();
  await page.getByRole("menuitem", { name: "Household" }).click();
  await expect(page.locator("main").getByRole("listitem")).toContainText(
    "Robin (you)"
  );
  await page.goto("/profile");
  await expect(page.getByRole("radio", { name: "#ec4899" })).toBeChecked();
  await expect(
    page.getByRole("radio", { name: "cat", exact: true })
  ).toBeChecked();
  ```

- **Password, refused.** Send the form empty, then with a wrong current password, then with a new one of 129 characters. The page says what is wrong each time.

  ```js
  const change = page.getByRole("button", { name: "Change password" });
  await change.click();
  await expect(page.getByText("Enter your current password")).toBeVisible();
  await expect(page.getByText("Use at least 8 characters")).toBeVisible();
  await page.getByLabel("Current password").fill("not the password");
  await page.getByLabel("New password").fill("battery staple");
  await change.click();
  await expect(page.getByText("Invalid password")).toBeVisible();
  await shot("wrong-current-password");
  await page.getByLabel("Current password").fill(PASSWORD);
  await page.getByLabel("New password").fill("x".repeat(129));
  await change.click();
  await expect(page.getByText("Password too long")).toBeVisible();
  ```

- **Password, changed.** Sign in on a second browser first. Then change the password with the right current one. The button says so, and both fields are empty again.

  ```js
  const laptop = await person("laptop");
  await laptop.goto("/sign-in");
  await signIn(laptop, household.email, PASSWORD);
  await expect(laptop).toHaveURL("/");
  await page.getByLabel("Current password").fill(PASSWORD);
  await page.getByLabel("New password").fill("battery staple");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(
    page.getByRole("button", { name: "Password changed" })
  ).toBeVisible();
  await expect(page.getByLabel("Current password")).toHaveValue("");
  await expect(page.getByLabel("New password")).toHaveValue("");
  await shot("password-changed");
  ```

- **Other browsers.** The second browser is signed out. The old password is refused there, and the new one works.

  ```js
  const laptop = await person("laptop");
  await laptop.goto("/");
  await expect(laptop).toHaveURL("/sign-in");
  await signIn(laptop, household.email, PASSWORD);
  await expect(laptop.getByText("Invalid email or password")).toBeVisible();
  await shot("old-password-refused", laptop);
  await signIn(laptop, household.email, "battery staple");
  await expect(laptop).toHaveURL("/");
  ```

- **Proof.** The browser that changed the password is still signed in.

  ```js
  await page.goto("/profile");
  await expect(page).toHaveURL("/profile");
  await expect(page.getByLabel("Email")).toHaveValue(household.email);
  return await shot("still-signed-in");
  ```

## Gotchas

- Changing the password and signing in each allow 3 tries from one address per 10 seconds of the clock. The steps above use all 3 of both. After that the page says `Too many requests. Please try again later.`, which isn't a bug.
- The other browser isn't thrown out at once. Its open page stays until the next page is opened. Until then `Save` says `You need to sign in.`, and `Change password` says `Unauthorized`.
- `Save` saves only what you changed, and the name field then shows the name without the spaces around it. The page then also shows what you changed in another browser meanwhile.
- Without a connection, `Change password` says `Something went wrong. Try again.` `Save` says `Can't reach Famly. Check your connection and try again.` Neither is sent later by itself.
- The name stops at 60 characters.
- After these steps, the person's password is `battery staple`, not `PASSWORD`. Start over with `newHousehold()`.
- `Saved` and `Password changed` last 1.5 seconds.
- The picture in the header is a button with the person's name as its label. The name isn't written there.
- `Save` needs `exact: true`, because `Saved` contains it. So do icons like `car`, because of `shopping-cart`. `pick` does that by itself.
- What is chosen can be read from the radios. How it looks is only visible in the `shot`. The round picture next to the name changes before saving; the one in the header only after.
- A person has one name and look, the same in all their households.
- A person can't delete their account or change their email here.
