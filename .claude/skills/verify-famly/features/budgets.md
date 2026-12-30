# Budgets

A budget is a stretch of days, usually from one payday to the next. It adds up what was earned and spent on those days, and can hold a limit for each category. Overview shows the budget that has today in it.

## Sub-features

- `budget-create` makes a budget, with dates suggested, and the limits of the budget before it. Without one before it, the limits come from the latest budget.
- `budget-edit` changes its name and dates. It saves only what you changed, so someone else's change to the rest stays.
- `budget-overlap` refuses dates that another budget has, an end before the start, and years outside 2000 to 2099.
- `budget-numbers` shows Earned, Spent and Left, and To pay when there are bills.
- `budget-limits` sets a limit per category, or removes it when the field is emptied, and shows how much is left or over.
- `budget-delete` removes the budget with its limits and its own bill amounts, and keeps its spends and incomes.

## How to get to it (user POV)

- Choose `Create budget` on Overview or Analytics, when no budget has today in it.
- Choose `Budgets` in the sidebar, then `New budget`.
- Choose a budget's name, or anywhere on its row, in the Budgets table.
- Choose `Set limits` in the Limits card on Overview, while there are none.
- Open its address, `/budgets/<id>`. One that isn't the open household's says `Budget not found`, also when it belongs to another household of yours.

## Driving it with famly.ts

Preconditions:

- `famly.ts doctor <run>` says `READY`.
- The first step makes a new household with a Food category and €60.00 spent on it today.

- **Create from Overview.** Overview says there is no budget for today. Choose `Create budget` and take the suggested dates. The numbers appear, with today's €60.00 as Spent.

  ```js
  const { id: household_id } = await newHousehold();
  const category_id = id();
  await insert([
    ["category", { id: category_id, household_id, name: "Food" }],
    [
      "transaction",
      {
        kind: "spend",
        id: id(),
        household_id,
        category_id,
        amount: 6000,
        date: day(0),
      },
    ],
  ]);
  await page.goto("/");
  await expect(page.getByText("No budget for today")).toBeVisible();
  await shot("no-budget");
  await page.getByRole("button", { name: "Create budget" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Start")).toHaveValue(day(0));
  await dialog.getByRole("button", { name: "Create budget" }).click();
  await expect(stat(page, "Spent")).toContainText("60.00");
  await expect(stat(page, "Left")).toContainText("-60.00");
  ```

- **Set a limit.** Choose `Set limits`. A limit of 0 is refused. Save 50. Overview says Food is 10.00 over.

  ```js
  await page.getByRole("link", { name: "Set limits" }).click();
  const save = page.getByRole("button", { name: "Save limits" });
  await page.getByLabel("Food limit").fill("0");
  await expect(
    page.getByText("Limits must be above 0, or empty for no limit")
  ).toBeVisible();
  await expect(save).toBeDisabled();
  await page.getByLabel("Food limit").fill("50");
  await save.click();
  await expect(save).toBeDisabled();
  await page.getByRole("link", { name: "Overview" }).click();
  await expect(page.getByText("60.00 of 50.00 · 10.00 over")).toBeVisible();
  await shot("over-the-limit");
  expect(
    await sql(
      "select l.amount from budget_limit l join budget p on p.id = l.budget_id where p.household_id = ?",
      household.id
    )
  ).toEqual([{ amount: 5000 }]);
  ```

- **Create from Budgets, overlapping.** Choose `New budget`. The suggested start is the day after the last budget. An end in the year 26 is refused, and so is one before the start. Move the start back into the last budget: the page refuses and names it by its dates.

  ```js
  await page.getByRole("link", { name: "Budgets" }).click();
  await page.getByRole("button", { name: "New budget" }).click();
  const dialog = page.getByRole("dialog");
  const [last] = await sql(
    "select end_date from budget where household_id = ?",
    household.id
  );
  const dayAfter = new Date(Date.parse(last.end_date) + 24 * 60 * 60 * 1000);
  await expect(dialog.getByLabel("Start")).toHaveValue(
    dayAfter.toISOString().slice(0, 10)
  );
  await dialog.getByLabel("Name").fill("Next one");
  const end = await dialog.getByLabel("End").inputValue();
  await dialog.getByLabel("End").fill("0026-01-31");
  await dialog.getByRole("button", { name: "Create budget" }).click();
  await expect(dialog.getByText("Pick a year from 2000 to 2099")).toBeVisible();
  await dialog.getByLabel("End").fill(last.end_date);
  await dialog.getByRole("button", { name: "Create budget" }).click();
  await expect(dialog.getByText("End can't be before start")).toBeVisible();
  await dialog.getByLabel("End").fill(end);
  await dialog.getByLabel("Start").fill(last.end_date);
  await dialog.getByRole("button", { name: "Create budget" }).click();
  await expect(
    dialog.getByText(/^These dates overlap .+ – .+\.$/)
  ).toBeVisible();
  await shot("overlap");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  expect(
    await sql("select id from budget where household_id = ?", household.id)
  ).toHaveLength(1);
  ```

- **Edit.** Open the budget from the table, name it, and move its start to tomorrow. Today's spend falls out of it. The browser's tab has the new name too.

  ```js
  await page.getByRole("cell").getByRole("link").click();
  await page.getByRole("button", { name: "Edit budget" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill("Holidays");
  await dialog.getByLabel("Start").fill(day(1));
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Holidays");
  await expect(stat(page, "Spent")).toHaveText("0.00EUR");
  await expect(page).toHaveTitle("Holidays · Famly");
  await shot("edited");
  ```

- **Limits come along.** Create the next budget. It has the same limit for Food. Delete it there, and go back to Holidays.

  ```js
  await page.getByRole("link", { name: "Budgets" }).click();
  await page.getByRole("button", { name: "New budget" }).click();
  await page.getByRole("dialog").getByLabel("Name").fill("Next one");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Create budget" })
    .click();
  await page.getByRole("link", { name: "Next one" }).click();
  await expect(page.getByLabel("Food limit")).toHaveValue("50.00");
  await shot("limit-came-along");
  await page.getByRole("button", { name: "Delete budget" }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Delete" })
    .click();
  await page.getByRole("link", { name: "Holidays" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Holidays");
  ```

- **Delete.** Choose `Delete budget` and confirm. The table is empty, and the spend is still there.

  ```js
  await page.getByRole("button", { name: "Delete budget" }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Delete" })
    .click();
  await expect(page).toHaveURL("/budgets");
  await expect(page.getByText("No budgets yet.")).toBeVisible();
  await page.getByRole("link", { name: "Transactions" }).click();
  await expect(page.getByRole("cell", { name: "€60.00" })).toBeVisible();
  ```

- **A refusal after closing.** Create a budget on days that are taken, and close its dialog while the save is on its way. The page says why it failed, until you close that message.

  ```js
  await insert([
    [
      "budget",
      {
        id: id(),
        household_id: household.id,
        name: "Taken",
        start_date: day(-5),
        end_date: day(5),
      },
    ],
  ]);
  await page.goto("/budgets");
  const sent = Promise.withResolvers();
  const go = Promise.withResolvers();
  await page.route("**/_serverFn/**", async (route) => {
    if (route.request().method() === "POST") {
      sent.resolve();
      await go.promise;
    }
    await route.continue();
  });
  await page.getByRole("button", { name: "New budget" }).click();
  await page.getByRole("dialog").getByLabel("Start").fill(day(5));
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Create budget" })
    .click();
  await sent.promise;
  await page.keyboard.press("Escape");
  go.resolve();
  const message = page
    .getByRole("listitem")
    .filter({ hasText: "Your last change failed" });
  await expect(message).toContainText("These dates overlap Taken.");
  await expect(page.getByRole("dialog")).toBeHidden();
  const close = message.getByRole("button", { name: "Close toast" });
  await close.click({ trial: true });
  await shot("failed-after-closing");
  await close.click();
  await expect(message).toBeHidden();
  await page.unroute("**/_serverFn/**");
  await page.getByRole("link", { name: "Taken" }).click();
  await page.getByRole("button", { name: "Delete budget" }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Delete" })
    .click();
  await expect(page.getByText("No budgets yet.")).toBeVisible();
  ```

- **Not found.** Open a budget that doesn't exist. The page says so, and leads back to Budgets.

  ```js
  await page.goto(`/budgets/${id()}`);
  await expect(page.getByText("Budget not found")).toBeVisible();
  await page.getByRole("link", { name: "Go to Budgets" }).click();
  await expect(page).toHaveURL("/budgets");
  await expect(page.getByText("No budgets yet.")).toBeVisible();
  ```

- **Proof.** With an income of 100 today, create a budget on the Budgets page and open it by its row. Its page shows the same Earned, Spent and Left as the table.

  ```js
  await insert([
    [
      "transaction",
      {
        kind: "income",
        id: id(),
        household_id: household.id,
        amount: 10000,
        date: day(0),
      },
    ],
  ]);
  await page.getByRole("link", { name: "Budgets" }).click();
  await page.getByRole("button", { name: "New budget" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Create budget" })
    .click();
  const row = page.getByRole("row").filter({ hasText: "Current" });
  await expect(row.getByRole("cell").nth(2)).toHaveText("€100.00");
  await expect(row.getByRole("cell").nth(3)).toHaveText("€60.00");
  await expect(row.getByRole("cell").nth(4)).toHaveText("€40.00");
  await shot("budgets-table");
  await row.getByRole("cell").nth(1).click();
  await expect(page).toHaveURL(/\/budgets\/.+/);
  await expect(stat(page, "Earned")).toHaveText("100.00EUR");
  await expect(stat(page, "Spent")).toHaveText("60.00EUR");
  await expect(stat(page, "Left")).toHaveText("40.00EUR");
  return await shot("budget-page");
  ```

## Gotchas

- Overview shows only the budget with today in it. A past or future one appears under Budgets, and in the list on [Analytics](./analytics.md).
- Both the first and the last day belong to the budget.
- The database refuses a shared day too, also from `insert`: it throws `budgets overlap`, and none of that call's rows are saved.
- The suggested dates start the day after the latest budget, also on Overview. When that budget is still to come or ended a while ago, change the dates, or Overview keeps saying `No budget for today`.
- Without a name, a budget is called by its dates. The Budgets page shows them twice then. Dates have their year when it isn't this year, or when the budget goes across a new year.
- `stat` includes the currency, like `60.00EUR`. `toContainText("0.00")` is also true for `60.00`, so use `toHaveText("0.00EUR")` for zero.
- `Save limits` and `Save bills` save only what you changed. A saved `50` turns into `50.00`.
- Fields you didn't change show what someone else saved, but only once the page gets fresh data: after `Save limits` or `Save bills`, even a failed one, after a change to the budget that worked, when you come back to its tab, or when you open it again. Until then the old amount isn't a bug.
- What you typed stays when someone else saves the same field, and saving it replaces theirs. Typing the amount you started from is no change: `Save` goes off, and the field shows their amount when you leave it.
- The field you are in never changes by itself. So after Enter it still says `950`, and `950.00` once you leave it.
- `over`, `left` and the bar on a budget's page follow what is typed, before it's saved. They don't prove a save.
- `Save limits` is off until something changed, while a field has something that isn't an amount, and while it saves. So off doesn't mean saved: look for the result on Overview before you read it with `sql`.
- Overview hides a category without a limit. That isn't a lost spend.
- When someone deletes a category or bill that you typed an amount for, its field goes once the page gets fresh data. The card then says so, until the next save.
- `Your last change failed` shows only when what started the save is closed already. An open dialog or card says it itself. This is so on every page.
- Without a connection a save fails at once, with `Can't reach Famly. Check your connection and try again.` It isn't sent later by itself.
