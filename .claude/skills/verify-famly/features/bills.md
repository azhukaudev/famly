# Bills

A bill is something the household pays in every budget, such as rent. Until it's paid, its money shows as To pay and is taken off Left. One click on Paid logs the spend. A single budget can have its own amount.

## Sub-features

- `bill-add`, `bill-edit` and `bill-delete` keep the list of bills.
- `bill-name` refuses a second bill with the same name.
- `bill-pay` logs a spend for what the bill still needs. Deleting that spend makes the bill unpaid again.
- `bill-budget-amount` changes the amount for one budget only.
- `bill-link` pays a bill with a spend logged by hand. `None` takes the payment back and keeps the spend. Turning the spend into an income takes it back too.

## How to get to it (user POV)

- Choose `Bills` in the sidebar, then `Add bill`, or the pencil or trash can on a row.
- Choose `Paid` next to a bill in the Bills card on Overview.
- Open a budget and change an amount in its Bills card.
- Pick a bill under `Bill` when you add or change a spend. An income has no `Bill`.

## Driving it with famly.ts

Preconditions:

- `famly.ts doctor <run>` says `READY`.
- The first step makes a new household with €2,000.00 earned in a budget around today.

- **Add a bill.** Send the dialog empty: it asks for a name and an amount. Then add Rent for 900. Overview takes it off Left as To pay.

  ```js
  const { id: household_id } = await newHousehold();
  await insert([
    [
      "budget",
      {
        id: id(),
        household_id,
        name: "Now",
        start_date: day(-10),
        end_date: day(10),
      },
    ],
    [
      "transaction",
      { id: id(), kind: "income", household_id, amount: 200000, date: day(0) },
    ],
  ]);
  await page.goto("/bills");
  await page.getByRole("button", { name: "Add bill" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Add bill" }).click();
  await expect(dialog.getByText("Enter a name")).toBeVisible();
  await expect(dialog.getByText("Enter an amount above 0")).toBeVisible();
  await dialog.getByLabel("Name").fill("Rent");
  await dialog.getByLabel("Amount (EUR)").fill("900");
  await dialog.getByRole("button", { name: "Add bill" }).click();
  await expect(page.getByRole("row").filter({ hasText: "Rent" })).toContainText(
    "€900.00"
  );
  await page.getByRole("link", { name: "Overview" }).click();
  await expect(stat(page, "To pay")).toContainText("900.00");
  await expect(stat(page, "Left")).toContainText("1,100.00");
  await shot("to-pay");
  ```

- **Same name.** Add another Rent. The dialog says it exists, and nothing is saved.

  ```js
  await page.getByRole("link", { name: "Bills" }).click();
  await page.getByRole("button", { name: "Add bill" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill("Rent");
  await dialog.getByLabel("Amount (EUR)").fill("1");
  await dialog.getByRole("button", { name: "Add bill" }).click();
  await expect(
    dialog.getByText('A bill named "Rent" already exists.')
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  expect(
    await sql("select amount from bill where household_id = ?", household.id)
  ).toEqual([{ amount: 90000 }]);
  ```

- **Pay it.** Choose `Paid` on Overview. The money moves from To pay to Spent, and Left stays the same. One spend is logged, linked to the bill.

  ```js
  await page.getByRole("link", { name: "Overview" }).click();
  await page.getByRole("button", { name: "Mark Rent paid" }).click();
  await expect(stat(page, "Spent")).toContainText("900.00");
  await expect(stat(page, "To pay")).toHaveText("0.00EUR");
  await expect(stat(page, "Left")).toContainText("1,100.00");
  await expect(
    page.getByRole("button", { name: "Mark Rent paid" })
  ).toBeHidden();
  await shot("paid");
  expect(
    await sql(
      'select s.amount, s.date, s.note, b.name from "transaction" s join bill b on b.id = s.bill_id where s.household_id = ?',
      household.id
    )
  ).toEqual([{ amount: 90000, date: day(0), note: "Rent", name: "Rent" }]);
  ```

- **Undo it.** Delete the spend. Rent is to pay again. Pay it once more.

  ```js
  await page.getByRole("link", { name: "Transactions" }).click();
  await page.getByRole("link", { name: "Spends" }).click();
  await page.getByRole("button", { name: "Delete spend" }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Delete" })
    .click();
  await expect(page.getByText("No spends yet.")).toBeVisible();
  await page.getByRole("link", { name: "Overview" }).click();
  await expect(stat(page, "To pay")).toHaveText("900.00EUR");
  await page.getByRole("button", { name: "Mark Rent paid" }).click();
  await expect(stat(page, "To pay")).toHaveText("0.00EUR");
  ```

- **Another amount for this budget.** Open the budget. 0 is refused for Rent. Set it to 1000. The missing 100 is to pay again. The Bills page still says €900.00.

  ```js
  await page.getByRole("link", { name: "Budgets" }).click();
  await page.getByRole("link", { name: "Now" }).click();
  await page.getByLabel("Rent amount").fill("0");
  await expect(
    page.getByText("Amounts must be above 0, or empty for the usual one")
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Save bills" })).toBeDisabled();
  await page.getByLabel("Rent amount").fill("1000");
  await page.getByRole("button", { name: "Save bills" }).click();
  await expect(stat(page, "To pay")).toHaveText("100.00EUR");
  await expect(page.getByText("Paid €900.00")).toBeVisible();
  await shot("own-amount");
  await page.getByRole("link", { name: "Bills" }).click();
  await expect(page.getByRole("row").filter({ hasText: "Rent" })).toContainText(
    "€900.00"
  );
  ```

- **Pay by hand.** Add a spend of 100 and pick Rent under `Bill`. Nothing is left to pay.

  ```js
  await page.getByRole("link", { name: "Transactions" }).click();
  await page.getByRole("button", { name: "Add transaction" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Amount (EUR)").fill("100");
  await dialog.getByLabel("Bill").click();
  await page.getByRole("option", { name: "Rent" }).click();
  await dialog.getByRole("button", { name: "Add spend" }).click();
  await expect(page.getByRole("cell", { name: "€100.00" })).toBeVisible();
  await page.getByRole("link", { name: "Overview" }).click();
  await expect(stat(page, "To pay")).toHaveText("0.00EUR");
  await expect(stat(page, "Spent")).toContainText("1,000.00");
  ```

- **Take the payment back.** Give that spend `None` under `Bill`. The 100 is to pay again, and Spent stays the same.

  ```js
  await page.getByRole("link", { name: "Transactions" }).click();
  await page
    .getByRole("row")
    .filter({ hasText: "€100.00" })
    .getByRole("button", { name: "Edit spend" })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Bill").click();
  await page.getByRole("option", { name: "None" }).click();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole("link", { name: "Overview" }).click();
  await expect(stat(page, "To pay")).toHaveText("100.00EUR");
  await expect(stat(page, "Spent")).toContainText("1,000.00");
  ```

- **Edit.** Rename the bill to Flat and make it 950. The row follows.

  ```js
  await page.getByRole("link", { name: "Bills" }).click();
  await page.getByRole("button", { name: "Edit Rent" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill("Flat");
  await dialog.getByLabel("Amount (EUR)").fill("950");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("row").filter({ hasText: "Flat" })).toContainText(
    "€950.00"
  );
  ```

- **Proof.** Delete the bill. Overview has no To pay anymore, and both spends stay.

  ```js
  await page.getByRole("button", { name: "Delete Flat" }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Delete" })
    .click();
  await expect(page.getByText("No bills yet.")).toBeVisible();
  await page.getByRole("link", { name: "Overview" }).click();
  await expect(stat(page, "Spent")).toContainText("1,000.00");
  await expect(stat(page, "To pay")).toBeHidden();
  expect(
    await sql(
      "select amount, bill_id from \"transaction\" where kind = 'spend' and household_id = ? order by amount",
      household.id
    )
  ).toEqual([
    { amount: 10000, bill_id: null },
    { amount: 90000, bill_id: null },
  ]);
  return await shot("after-delete");
  ```

## Gotchas

- Without a budget that has today in it, Overview has no Bills card and no `Paid` button. A spend logged by hand still pays the bill in the budget of its date. For a past or future budget that is the only way.
- A bill belongs to every budget that ends on or after the day it was added. Older budgets don't get it.
- A new amount for a bill also counts in finished budgets, unless they have their own. When it's higher, a paid one has the difference to pay. When it's lower, the bill stays paid and Spent doesn't change.
- A bill's spend pays the budget its date is in. Moving the date to another budget moves the payment.
- `To pay` is missing, not zero, on Overview and on a budget's page when that budget has no bills. In the Budgets table the column is there as soon as one budget has bills, with €0.00 for the others.
- Picking a bill for a spend fills in nothing else. The Transactions table doesn't show the bill either: open the spend to see it.
- `Paid` gives the spend the bill's category. [Categories](./categories.md) checks that.
- `Paid €900.00` on a budget's page says what was paid, not that it was enough: only the check mark does. Overview shows what is left, next to the `Paid` button.
- The `Paid` button's name for a screen reader is `Mark Rent paid`.
- An empty amount in a budget means the usual one, shown in gray. It isn't zero.
