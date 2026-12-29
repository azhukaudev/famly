# Transactions

A transaction is money going out (a spend) or coming in (an income), logged by hand. One page lists both, the newest first. Everyone in the household sees each entry with who added it. The totals on Overview and Analytics follow at once, when the entry's date is in the period they show.

## Sub-features

- `spend-add` logs a spend with a category, date and note.
- `spend-amount` reads amounts the way people type them, asks when one is unclear, and refuses zero.
- `spend-edit` and `spend-delete` change and remove one.
- `spend-day` shows one day's spends, from the heatmap.
- `income-add`, `income-edit` and `income-delete` do the same for incomes, which have no category and no bill.
- `money-kind` turns a spend into an income, or back.
- `money-filter` shows only spends or only incomes.
- `money-pages` shows long lists 50 at a time, with `Show more` for the rest.
- `money-shared` shows the entries to everyone in the household, who can all change and delete them. `Added by` stays the person who added it.

## How to get to it (user POV)

- Choose `Transactions` in the sidebar, then `Add transaction`, and `Spend` or `Income` on top.
- Choose `All`, `Spends` or `Incomes` above the list.
- Choose the pencil or the trash can on a row.
- Choose a colored square in `Daily spending` on Overview, for that day's spends.
- Choose `Show more` under a list with more than 50 entries.
- Open `/transactions?kind=spend&date=YYYY-MM-DD`. Either one can be left out, and a value that isn't right is ignored.
- Choose `Paid` next to a bill, which logs a spend. See [Bills](./bills.md).

## Driving it with famly.ts

Preconditions:

- `famly.ts doctor <run>` says `READY`.
- The first step makes a new household with a Food category and a period around today.

- **Refuse zero.** Choose `Add transaction`. It starts as a spend, with today and Uncategorized. Send it without an amount and a date. The dialog asks for both. A zero isn't enough either, and nothing is saved.

  ```js
  const { id: household_id } = await newHousehold();
  await insert([
    ["category", { id: id(), household_id, name: "Food" }],
    [
      "period",
      { id: id(), household_id, start_date: day(-10), end_date: day(10) },
    ],
  ]);
  await page.goto("/transactions");
  await expect(page.getByText("No transactions yet.")).toBeVisible();
  await page.getByRole("button", { name: "Add transaction" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("radio", { name: "Spend" })).toBeChecked();
  await expect(dialog.getByLabel("Date")).toHaveValue(day(0));
  await expect(dialog.getByLabel("Category")).toHaveText("Uncategorized");
  await dialog.getByLabel("Date").fill("");
  await dialog.getByRole("button", { name: "Add spend" }).click();
  await expect(dialog.getByText("Enter an amount above 0")).toBeVisible();
  await expect(dialog.getByText("Pick a date")).toBeVisible();
  await shot("no-amount");
  await dialog.getByLabel("Date").fill(day(0));
  await dialog.getByLabel("Amount (EUR)").fill("0");
  await dialog.getByRole("button", { name: "Add spend" }).click();
  await expect(dialog.getByText("Pick a date")).toBeHidden();
  await expect(dialog.getByText("Enter an amount above 0")).toBeVisible();
  expect(
    await sql(
      'select id from "transaction" where household_id = ?',
      household.id
    )
  ).toEqual([]);
  ```

- **Add a spend.** Fill in 45,50 with a comma, Food, yesterday and a note. The table shows €45.50 with your name.

  ```js
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Amount (EUR)").fill("45,50");
  await dialog.getByLabel("Category").click();
  await page.getByRole("option", { name: "Food" }).click();
  await dialog.getByLabel("Date").fill(day(-1));
  await dialog.getByLabel("Note").fill("Lunch");
  await dialog.getByRole("button", { name: "Add spend" }).click();
  const row = page.getByRole("row").filter({ hasText: "Lunch" });
  await expect(row).toContainText("€45.50");
  await expect(row).toContainText("Food");
  await expect(row).toContainText("Test");
  await shot("spend-added");
  expect(
    await sql(
      'select kind, amount, date, note from "transaction" where household_id = ?',
      household.id
    )
  ).toEqual([{ kind: "spend", amount: 4550, date: day(-1), note: "Lunch" }]);
  ```

- **Edit a spend.** The dialog opens with the old amount selected, so typing replaces it. Type 1,234 key by key: the dialog asks if that is 1234 or 1.23. Type on to 1,234.56. It is read as 1234.56.

  ```js
  await page.getByRole("button", { name: "Edit spend" }).click();
  const dialog = page.getByRole("dialog");
  const amount = dialog.getByLabel("Amount (EUR)");
  await expect(amount).toBeFocused();
  await page.keyboard.type("1,234");
  await expect(amount).toHaveValue("1,234");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(
    dialog.getByText("Enter 1234 or 1.23", { exact: true })
  ).toBeVisible();
  await shot("unclear-amount");
  await amount.click();
  await page.keyboard.type(".56");
  await expect(amount).toHaveValue("1,234.56");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("cell", { name: "€1,234.56" })).toBeVisible();
  ```

- **Add an income.** Type an amount and a note, then choose `Income`. Category goes away, and what you typed stays. The row says Income, with a plus. Overview shows both, and what is left.

  ```js
  await page.getByRole("button", { name: "Add transaction" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Amount (EUR)").fill("2000");
  await dialog.getByLabel("Note").fill("Salary");
  await expect(dialog.getByLabel("Category")).toBeVisible();
  await dialog.getByText("Income", { exact: true }).click();
  await expect(dialog.getByLabel("Category")).toBeHidden();
  await expect(dialog.getByLabel("Amount (EUR)")).toHaveValue("2000");
  await shot("income-dialog");
  await dialog.getByRole("button", { name: "Add income" }).click();
  const row = page.getByRole("row").filter({ hasText: "Salary" });
  await expect(row).toContainText("+€2,000.00");
  await expect(row).toContainText("Income");
  await shot("both-kinds");
  await page.getByRole("link", { name: "Overview" }).click();
  await expect(stat(page, "Earned")).toContainText("2,000.00");
  await expect(stat(page, "Spent")).toContainText("1,234.56");
  await expect(stat(page, "Left")).toContainText("765.44");
  await shot("overview-totals");
  ```

- **One kind.** `Incomes` shows only the income, `Spends` only the spend, `All` both. The address remembers it, so loading the page again changes nothing.

  ```js
  await page.getByRole("link", { name: "Transactions" }).click();
  const kinds = page.getByRole("navigation").filter({ hasText: "Incomes" });
  const pencils = page.getByRole("button", { name: /^Edit / });
  await expect(pencils).toHaveCount(2);
  await kinds.getByRole("link", { name: "Incomes" }).click();
  await expect(page).toHaveURL("/transactions?kind=income");
  await expect(pencils).toHaveCount(1);
  await expect(page.getByRole("cell", { name: "Salary" })).toBeVisible();
  await page.reload();
  await expect(pencils).toHaveCount(1);
  await shot("only-incomes");
  await kinds.getByRole("link", { name: "Spends" }).click();
  await expect(page.getByRole("cell", { name: "Lunch" })).toBeVisible();
  await expect(pencils).toHaveCount(1);
  await kinds.getByRole("link", { name: "All" }).click();
  await expect(pencils).toHaveCount(2);
  ```

- **The wrong kind.** Turn the spend into an income. Overview counts it as earned, and its category is gone from the database. Turn it back and pick Food again.

  ```js
  await page.getByRole("button", { name: "Edit spend" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByText("Income", { exact: true }).click();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("button", { name: "Edit income" })).toHaveCount(
    2
  );
  expect(
    await sql(
      "select kind, category_id from \"transaction\" where household_id = ? and note = 'Lunch'",
      household.id
    )
  ).toEqual([{ kind: "income", category_id: null }]);
  await page.getByRole("link", { name: "Overview" }).click();
  await expect(stat(page, "Earned")).toContainText("3,234.56");
  await expect(stat(page, "Spent")).toHaveText("0.00EUR");
  await shot("now-an-income");
  await page.getByRole("link", { name: "Transactions" }).click();
  await page
    .getByRole("row")
    .filter({ hasText: "Lunch" })
    .getByRole("button", { name: "Edit income" })
    .click();
  await dialog.getByText("Spend", { exact: true }).click();
  await dialog.getByLabel("Category").click();
  await page.getByRole("option", { name: "Food" }).click();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(
    page.getByRole("row").filter({ hasText: "Lunch" })
  ).toContainText("Food");
  await page.getByRole("link", { name: "Overview" }).click();
  await expect(stat(page, "Earned")).toContainText("2,000.00");
  ```

- **One day, from the heatmap.** Choose yesterday's square on Overview. Transactions opens with only that day's spends. Another day says it has none. The button with the day brings all spends back.

  ```js
  await page.getByRole("link", { name: /· €1,234\.56$/ }).click();
  await expect(page).toHaveURL(`/transactions?kind=spend&date=${day(-1)}`);
  await expect(page.getByRole("cell", { name: "€1,234.56" })).toBeVisible();
  await shot("one-day");
  await page.goto(`/transactions?kind=spend&date=${day(-2)}`);
  await expect(page.getByText(/^No spends on /)).toBeVisible();
  await page.getByRole("link", { name: /show all spends$/ }).click();
  await expect(page.getByRole("cell", { name: "€1,234.56" })).toBeVisible();
  ```

- **Edit and delete an income.** Change it to 2500, then delete it. `Cancel` in the question keeps it.

  ```js
  await page.getByRole("link", { name: "Incomes" }).click();
  await page.getByRole("button", { name: "Edit income" }).click();
  await page.getByRole("dialog").getByLabel("Amount (EUR)").fill("2500");
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("cell", { name: "€2,500.00" })).toBeVisible();
  const question = page.getByRole("alertdialog");
  await page.getByRole("button", { name: "Delete income" }).click();
  await question.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("cell", { name: "€2,500.00" })).toBeVisible();
  await page.getByRole("button", { name: "Delete income" }).click();
  await question.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("No incomes yet.")).toBeVisible();
  expect(
    await sql(
      "select id from \"transaction\" where kind = 'income' and household_id = ?",
      household.id
    )
  ).toEqual([]);
  ```

- **Long lists.** With 60 incomes on earlier days, Incomes shows 50. `Show more` brings the rest and goes away.

  ```js
  await insert(
    Array.from({ length: 60 }, (_, index) => [
      "transaction",
      {
        kind: "income",
        id: `many-${index}-${household.id}`,
        household_id: household.id,
        amount: 100,
        date: day(-20 - index),
      },
    ])
  );
  await page.goto("/transactions?kind=income");
  const rows = page.getByRole("button", { name: "Edit income" });
  await expect(rows).toHaveCount(50);
  await page.getByRole("button", { name: "Show more" }).click();
  await expect(rows).toHaveCount(60);
  await expect(page.getByRole("button", { name: "Show more" })).toBeHidden();
  await shot("all-incomes");
  ```

- **Shared.** A second person joins with the code and sees the spend, with who added it.

  ```js
  const robin = await person("Robin");
  await robin.goto("/sign-up");
  await robin.getByLabel("Name").fill("Robin");
  await robin.getByLabel("Email").fill(`${id()}@example.com`);
  await robin.getByLabel("Password").fill(PASSWORD);
  await robin.getByRole("button", { name: "Create account" }).click();
  await expect(robin).toHaveURL("/onboarding");
  const [{ invite_code }] = await sql(
    "select invite_code from household where id = ?",
    household.id
  );
  await robin.getByLabel("Invite code").fill(invite_code);
  await robin.getByRole("button", { name: "Join household" }).click();
  await robin.getByRole("link", { name: "Transactions" }).click();
  await expect(
    robin.getByRole("row").filter({ hasText: "€1,234.56" })
  ).toContainText("Test");
  await shot("seen-by-robin", robin);
  ```

- **On a small phone.** With a bill, the dialog is taller than the screen. It opens at the top, with the amount ready to type in, and scrolls down to `Cancel`.

  ```js
  await insert([
    [
      "bill",
      { id: id(), household_id: household.id, name: "Rent", amount: 1000 },
    ],
  ]);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/transactions");
  await page.getByRole("button", { name: "Add transaction" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Amount (EUR)")).toBeFocused();
  await expect(dialog.getByRole("button", { name: "Close" })).toBeInViewport({
    ratio: 1,
  });
  await shot("phone-top");
  await dialog.hover();
  await page.mouse.wheel(0, 1000);
  const cancel = dialog.getByRole("button", { name: "Cancel" });
  await expect(cancel).toBeInViewport({ ratio: 1 });
  await shot("phone-bottom");
  await cancel.click();
  await expect(dialog).toBeHidden();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/transactions");
  ```

- **Proof.** Delete the spend. It is gone from the table, the database and Overview.

  ```js
  await page.getByRole("link", { name: "Transactions" }).click();
  await page.getByRole("link", { name: "Spends" }).click();
  await page.getByRole("button", { name: "Delete spend" }).click();
  await shot("delete-question");
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Delete" })
    .click();
  await expect(page.getByText("No spends yet.")).toBeVisible();
  expect(
    await sql(
      "select id from \"transaction\" where kind = 'spend' and household_id = ?",
      household.id
    )
  ).toEqual([]);
  await page.getByRole("link", { name: "Overview" }).click();
  await expect(stat(page, "Spent")).toHaveText("0.00EUR");
  return await shot("after-delete");
  ```

## Gotchas

- `Add transaction` opens the dialog. The button that sends it says `Add spend` or `Add income`.
- The circles of `Spend` and `Income` are hidden behind their words, so click the word: `dialog.getByText("Income", { exact: true })`.
- `transaction` is a word of SQL itself. In `sql` it needs quotes: `from \"transaction\"`. Without them the query fails. `insert` adds them.
- With only incomes shown, a new one starts as an income. Everywhere else it starts as a spend.
- A spend that becomes an income loses its category and its bill, and the bill has to be paid again.
- The amount field drops letters, spaces and minus signs, but keeps commas and dots. What they mean is decided when the whole amount is there. In euros `1,234` and `1.234` stay unclear, so they aren't saved. In yen, which has no decimals, both are 1234. In a currency with three decimals, like KWD, only the comma is unclear.
- `fill` enters the whole text at once, like pasting. Use `pressSequentially` to type key by key. It starts at the front of a field that isn't focused, so to add to an amount, click it and use `page.keyboard.type`.
- Only days with spends are links in the heatmap. The empty squares are not.
- The page doesn't update while it stays open when another person changes something. People see it when they come back to the browser tab. In a run, open the page again, or go to another page and back.
- Saving an entry that someone else deleted says `This transaction no longer exists.` A spend with a category that is gone says `This category no longer exists.`
- Lists start with the newest date. An entry with an old date can be further down, or behind `Show more`.
- With another day shown, a new spend still starts with today. It's saved, but only visible once the day is taken off.
- `Bill` is in the dialog only for a spend, and only when the household has a bill. See [Bills](./bills.md).
- Overview's numbers count every spend in the current period, also one with a date still to come. Its heatmap counts the last year up to today, in any period.
