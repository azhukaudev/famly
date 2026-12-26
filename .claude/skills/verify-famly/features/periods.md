# Periods

A period is a stretch of days, usually from one payday to the next. It adds up what was earned and spent on those days, and can hold a limit for each category. Overview shows the period that has today in it.

## Sub-features

- `period-create` makes a period, with dates suggested, and the limits of the period before it.
- `period-edit` changes its name and dates.
- `period-overlap` refuses dates that another period has, and an end before the start.
- `period-numbers` shows Earned, Spent and Left, and To pay when there are bills.
- `period-limits` sets a limit per category, and shows how much is left or over.
- `period-delete` removes the period and keeps its money.

## How to get to it (user POV)

- Choose `Create period` on Overview or Analytics, when no period has today in it.
- Choose `Periods` in the sidebar, then `New period`.
- Choose a period's name, or anywhere on its row, in the Periods table.
- Choose `Set limits` in the Budgets card on Overview, while there are none.
- Open its address, `/periods/<id>`. One that isn't the family's says `Period not found`.

## Driving it with famly.ts

Preconditions:

- `famly.ts doctor <run>` says `READY`.
- The first step makes a new family with a Food category and €60.00 spent on it today.

- **Create from Overview.** Overview says there is no period for today. Choose `Create period` and take the suggested dates. The numbers appear, with today's €60.00 as Spent.

  ```js
  const { id: family_id } = await newFamily();
  const category_id = id();
  await insert([
    ["category", { id: category_id, family_id, name: "Food" }],
    ["spend", { id: id(), family_id, category_id, amount: 6000, date: day(0) }],
  ]);
  await page.goto("/");
  await expect(page.getByText("No period for today")).toBeVisible();
  await shot("no-period");
  await page.getByRole("button", { name: "Create period" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Start")).toHaveValue(day(0));
  await dialog.getByRole("button", { name: "Create period" }).click();
  await expect(stat(page, "Spent")).toContainText("60.00");
  await expect(stat(page, "Left")).toContainText("-60.00");
  ```

- **Set a limit.** Choose `Set limits`. A limit of 0 is refused. Save 50. Overview says Food is 10.00 over.

  ```js
  await page.getByRole("link", { name: "Set limits" }).click();
  const save = page.getByRole("button", { name: "Save limits" });
  await page.getByLabel("Food limit").fill("0");
  await expect(page.getByText("Limits must be above 0, or empty for no limit")).toBeVisible();
  await expect(save).toBeDisabled();
  await page.getByLabel("Food limit").fill("50");
  await save.click();
  await expect(save).toBeDisabled();
  await page.getByRole("link", { name: "Overview" }).click();
  await expect(page.getByText("60.00 of 50.00 · 10.00 over")).toBeVisible();
  await shot("over-the-limit");
  expect(
    await sql(
      "select l.amount from period_limit l join period p on p.id = l.period_id where p.family_id = ?",
      family.id,
    ),
  ).toEqual([{ amount: 5000 }]);
  ```

- **Create from Periods, overlapping.** Choose `New period`. The suggested start is the day after the last period. An end before it is refused. Move the start back into the last period: the page refuses and names it by its dates.

  ```js
  await page.getByRole("link", { name: "Periods" }).click();
  await page.getByRole("button", { name: "New period" }).click();
  const dialog = page.getByRole("dialog");
  const [last] = await sql("select end_date from period where family_id = ?", family.id);
  const dayAfter = new Date(Date.parse(last.end_date) + 24 * 60 * 60 * 1000);
  await expect(dialog.getByLabel("Start")).toHaveValue(dayAfter.toISOString().slice(0, 10));
  await dialog.getByLabel("Name").fill("Next one");
  const end = await dialog.getByLabel("End").inputValue();
  await dialog.getByLabel("End").fill(last.end_date);
  await dialog.getByRole("button", { name: "Create period" }).click();
  await expect(dialog.getByText("End can't be before start")).toBeVisible();
  await dialog.getByLabel("End").fill(end);
  await dialog.getByLabel("Start").fill(last.end_date);
  await dialog.getByRole("button", { name: "Create period" }).click();
  await expect(dialog.getByText(/^These dates overlap .+ – .+\.$/)).toBeVisible();
  await shot("overlap");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  expect(await sql("select id from period where family_id = ?", family.id)).toHaveLength(1);
  ```

- **Edit.** Open the period from the table, name it, and move its start to tomorrow. Today's spend falls out of it.

  ```js
  await page.getByRole("cell").getByRole("link").click();
  await page.getByRole("button", { name: "Edit period" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill("Holidays");
  await dialog.getByLabel("Start").fill(day(1));
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Holidays");
  await expect(stat(page, "Spent")).toHaveText("0.00EUR");
  await shot("edited");
  ```

- **Limits come along.** Create the next period. It has the same limit for Food. Delete it there, and go back to Holidays.

  ```js
  await page.getByRole("link", { name: "Periods" }).click();
  await page.getByRole("button", { name: "New period" }).click();
  await page.getByRole("dialog").getByLabel("Name").fill("Next one");
  await page.getByRole("dialog").getByRole("button", { name: "Create period" }).click();
  await page.getByRole("link", { name: "Next one" }).click();
  await expect(page.getByLabel("Food limit")).toHaveValue("50.00");
  await shot("limit-came-along");
  await page.getByRole("button", { name: "Delete period" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await page.getByRole("link", { name: "Holidays" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Holidays");
  ```

- **Delete.** Choose `Delete period` and confirm. The table is empty, and the spend is still there.

  ```js
  await page.getByRole("button", { name: "Delete period" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(page).toHaveURL("/periods");
  await expect(page.getByText("No periods yet.")).toBeVisible();
  await page.getByRole("link", { name: "Spends" }).click();
  await expect(page.getByRole("cell", { name: "€60.00" })).toBeVisible();
  ```

- **Not found.** Open a period that doesn't exist. The page says so, and leads back to Periods.

  ```js
  await page.goto(`/periods/${id()}`);
  await expect(page.getByText("Period not found")).toBeVisible();
  await page.getByRole("link", { name: "Go to Periods" }).click();
  await expect(page).toHaveURL("/periods");
  await expect(page.getByText("No periods yet.")).toBeVisible();
  ```

- **Proof.** Create a period on the Periods page and open it by its row. Its page shows the same numbers as the table. On a phone the table is a list, with only `Left` as a number.

  ```js
  await page.getByRole("link", { name: "Periods" }).click();
  await page.getByRole("button", { name: "New period" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Create period" }).click();
  const row = page.getByRole("row").filter({ hasText: "Current" });
  const spent = { name: "€60.00", exact: true };
  await expect(row.getByRole("cell", spent)).toBeVisible();
  await shot("periods-table");
  const mobile = await phone();
  await mobile.goto("/periods");
  await expect(mobile.getByRole("cell", { name: "Left -€60.00" })).toBeInViewport({ ratio: 1 });
  await expect(mobile.getByRole("cell", spent)).toBeHidden();
  await shot("periods-phone", mobile);
  await row.getByRole("cell").nth(1).click();
  await expect(page).toHaveURL(/\/periods\/.+/);
  await expect(stat(page, "Spent")).toContainText("60.00");
  return await shot("period-page");
  ```

## Gotchas

- Overview shows only the period with today in it. A past or future one appears under Periods, and in the list on [Analytics](./analytics.md).
- Both the first and the last day belong to the period.
- The database refuses a shared day too, also from `insert`: it throws `periods overlap`, and none of that call's rows are saved.
- Without a name, a period is called by its dates. The Periods page shows them twice then.
- On a phone or in a narrow window, `Earned`, `Spent` and `To pay` are only on the period's page.
- `stat` includes the currency, like `60.00EUR`. `toContainText("0.00")` is also true for `60.00`, so use `toHaveText("0.00EUR")` for zero.
- `Save limits` is off until something changed, and also while it saves. So off doesn't mean saved: look for the result on Overview before you read it with `sql`.
- Overview hides a category without a limit. That isn't a lost spend.
