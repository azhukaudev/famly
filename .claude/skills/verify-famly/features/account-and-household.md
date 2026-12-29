# Account and household

A person makes an account, then creates a household or joins one with its invite code. Everyone in a household sees and changes the same money. Without an account or a household, every other page leads back here.

## Sub-features

- `account-sign-up` makes an account and signs in. It refuses an email that has one.
- `account-sign-in` signs in, and says when the password is wrong.
- `account-sign-out` signs out and closes the app's pages.
- `household-create` makes a household with a currency and starting categories.
- `household-join` joins a household with its code, in capitals or not, and says when the code is wrong, or when you are in that household already.
- `account-guard` sends people to sign-in or onboarding when they need it first, and away from there when they don't.

## How to get to it (user POV)

- Open any page but `/sign-up` while signed out: it leads to `/sign-in`.
- Choose `Create an account` on the sign-in page, or `Sign in` on the sign-up page.
- Sign in without a household: it leads to `/onboarding`.
- Choose the round picture at the top right, then `Sign out`.
- Choose the round picture, then `Household`, to find the invite code.
- With a household already, choose it at the top left, then `Add household`, to create or join another one. [Sidebar and header](./sidebar.md) has the steps for creating.

## Driving it with famly.ts

Preconditions:

- `famly.ts doctor <run>` says `READY`. Nothing else: the first step signs out.

- **Guard, signed out.** Open Transactions as a visitor. The sign-in page opens instead.

  ```js
  await signedOut();
  await page.goto("/transactions");
  await expect(page).toHaveURL("/sign-in");
  ```

- **Sign up.** Go to sign-up from sign-in and try a short password. It asks for 8 characters. With a good one, onboarding opens.

  ```js
  household.email = `${id()}@example.com`;
  await page.getByRole("link", { name: "Create an account" }).click();
  await page.getByLabel("Name").fill("Alex");
  await page.getByLabel("Email").fill(household.email);
  await page.getByLabel("Password").fill("short");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Use at least 8 characters")).toBeVisible();
  await page.getByLabel("Password").fill(PASSWORD);
  await shot("sign-up");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL("/onboarding");
  ```

- **Guard, no household.** Open Overview before having a household. Onboarding opens instead.

  ```js
  await page.goto("/");
  await expect(page).toHaveURL("/onboarding");
  ```

- **Create a household.** Name it, pick Japanese yen, and create it. Overview opens with the household's name in the header. The household has that currency and the starting categories.

  ```js
  await page.getByLabel("Household name").fill("The Foxes");
  await page.getByLabel("Currency").click();
  await page.getByRole("option", { name: "JPY · Japanese Yen" }).click();
  await page.getByRole("button", { name: "Create household" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("button", { name: /^Household / })).toHaveText(
    "The Foxes"
  );
  const [saved] = await sql(
    "select id, currency, (select count(*) from category where household_id = household.id) as categories from household where name = 'The Foxes' order by rowid desc"
  );
  expect(saved).toMatchObject({ currency: "JPY", categories: 6 });
  household.id = saved.id;
  ```

- **Guard, with a household.** Sign-in, sign-up and onboarding all lead to Overview now.

  ```js
  for (const address of ["/sign-in", "/sign-up", "/onboarding"]) {
    await page.goto(address);
    await expect(page).toHaveURL("/");
  }
  ```

- **Join, wrong code.** A second person signs up in another browser. The first person's email is refused, their own works. A code that is too short and one that nobody has are refused too, and they stay on onboarding.

  ```js
  const robin = await person("Robin");
  await robin.goto("/sign-up");
  await robin.getByLabel("Name").fill("Robin");
  await robin.getByLabel("Email").fill(household.email);
  await robin.getByLabel("Password").fill(PASSWORD);
  await robin.getByRole("button", { name: "Create account" }).click();
  await expect(
    robin.getByText("User already exists. Use another email.")
  ).toBeVisible();
  await shot("email-taken", robin);
  await robin.getByLabel("Email").fill(`${id()}@example.com`);
  await robin.getByRole("button", { name: "Create account" }).click();
  await expect(robin).toHaveURL("/onboarding");
  await robin.getByLabel("Invite code").fill("ABC");
  await robin.getByRole("button", { name: "Join household" }).click();
  await expect(robin.getByText("Enter the 8-character code")).toBeVisible();
  await robin.getByLabel("Invite code").fill("WRONGONE");
  await robin.getByRole("button", { name: "Join household" }).click();
  await expect(
    robin.getByText("No household has this invite code.")
  ).toBeVisible();
  ```

- **Join.** The first person copies the code from the Household page. The second person enters it in small letters and lands in the same household.

  ```js
  await page.getByRole("button", { name: "Alex" }).click();
  await page.getByRole("menuitem", { name: "Household" }).click();
  await page.getByRole("button", { name: "Copy invite code" }).click();
  const code = await page.evaluate(() => navigator.clipboard.readText());
  const robin = await person("Robin");
  await robin.getByLabel("Invite code").fill(code.toLowerCase());
  await robin.getByRole("button", { name: "Join household" }).click();
  await expect(robin).toHaveURL("/");
  await expect(robin.getByRole("button", { name: /^Household / })).toHaveText(
    "The Foxes"
  );
  await shot("joined", robin);
  const members = await sql(
    "select user_id from household_member where household_id = ?",
    household.id
  );
  expect(members).toHaveLength(2);
  ```

- **Join again.** Robin enters the same code once more, from `Add household`. The page refuses, because Robin is in it already.

  ```js
  const robin = await person("Robin");
  await robin.getByRole("button", { name: /^Household / }).click();
  await robin.getByRole("menuitem", { name: "Add household" }).click();
  await expect(robin).toHaveURL("/add-household");
  const [{ code }] = await sql(
    "select invite_code as code from household where id = ?",
    household.id
  );
  await robin.getByLabel("Invite code").fill(code);
  await robin.getByRole("button", { name: "Join household" }).click();
  await expect(
    robin.getByText("You are already in this household.")
  ).toBeVisible();
  await shot("already-in", robin);
  ```

- **Sign out.** Choose your picture, then `Sign out`. Sign-in opens, and Overview is closed.

  ```js
  await page.getByRole("button", { name: "Alex" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/sign-in");
  await page.goto("/");
  await expect(page).toHaveURL("/sign-in");
  ```

- **Sign in.** Try a wrong password: the page says so. The right one opens Overview.

  ```js
  await signIn(page, household.email, "not the password");
  await expect(page.getByText("Invalid email or password")).toBeVisible();
  await shot("wrong-password");
  await signIn(page, household.email, PASSWORD);
  await expect(page).toHaveURL("/");
  ```

- **Proof.** The Household page shows both people.

  ```js
  await page.goto("/household");
  const members = page.locator("main").getByRole("listitem");
  await expect(members.filter({ hasText: "Alex" })).toBeVisible();
  await expect(members.filter({ hasText: "Robin" })).toBeVisible();
  return await shot("household-of-two");
  ```

## Gotchas

- Sign-up and sign-in each allow 3 tries from one address. Then the page says `Too many requests. Please try again later.` Tries are counted per 10 seconds of the clock, so after at most 10 seconds the next 3 are allowed. `signedOut`, `newHousehold` and each new `person` get their own address. Don't repeat sign-in steps in a loop.
- Without an answer from the server, both forms say `Something went wrong. Try again.`
- Joining allows 5 tries per person, right codes included. Codes the form itself refuses don't count. Then it says `Too many tries. Wait a minute and try again.` Tries are counted per minute of the clock, so after at most a minute the next 5 are allowed.
- With a household, signing in always opens Overview, in the household opened last, not the page that was asked for first.
- `newHousehold()` makes the household straight in the database, without starting categories. To check those, create the household on the page, as above.
- `newHousehold()` and `signedOut()` close the browsers of every `person`.
- When the answer to `Create household` gets lost, choosing it again opens the household that was already made, with the name and currency the form has now.
- When the answer to `Join household` gets lost, the person is in anyway. Joining again says `You are already in this household.` Loading the page again opens Overview from `/onboarding`. `/add-household` stays, with the joined household in the header.
- A new account has no household yet, so signing in leads to `/onboarding`. That isn't an error.
