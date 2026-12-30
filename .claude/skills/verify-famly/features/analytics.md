# Analytics

Two charts of one budget: the current one, or another picked at the top. Spending pace draws what was spent so far, and where it ends up at this pace. It says the day the money runs out, or how much will be left. Spends by category shows who took what share.

## Sub-features

- `pace-runs-out` says the day the money ends.
- `pace-lasts` says what is left on the last day.
- `pace-over` says how much more was spent than was earned, after the bills still to pay.
- `pace-tooltip` shows a day's amount under the pointer.
- `pace-bills` counts bills still to pay, but not as a daily habit.
- `category-share` lists the categories with amounts and shares, biggest first.
- `budget-picker` shows another budget, finished or still to come.
- `analytics-empty` stands in without a budget or without money.

## How to get to it (user POV)

- Choose `Analytics` in the sidebar.
- Choose a budget in the list at the top right. It's there once the household has a budget.
- Point at the line chart or at the pie for the amounts.

## Driving it with famly.ts

Preconditions:

- `famly.ts doctor <run>` says `READY`.
- The first step makes a new, empty household.

- **No budget.** Analytics says there is no budget for today. Create one there. Then it says there is no money yet.

  ```js
  await newHousehold();
  await page.goto("/");
  await page.getByRole("link", { name: "Analytics" }).click();
  await expect(page.getByRole("heading", { name: "Analytics" })).toBeVisible();
  await expect(page.getByText("No budget for today")).toBeVisible();
  await page.getByRole("button", { name: "Create budget" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Create budget" })
    .click();
  await expect(page.getByText("No income or spends yet")).toBeVisible();
  await expect(page.getByText("No spends yet")).toBeVisible();
  await shot("empty");
  ```

- **Only an old budget.** Without a budget for today, the list says `Pick a budget`. The old one can still be shown.

  ```js
  const { id: household_id } = await newHousehold();
  await insert([
    [
      "budget",
      {
        id: id(),
        household_id,
        name: "Old",
        start_date: day(-90),
        end_date: day(-61),
      },
    ],
    [
      "transaction",
      { id: id(), kind: "spend", household_id, amount: 30000, date: day(-90) },
    ],
  ]);
  await page.goto("/analytics");
  const picker = page.getByRole("combobox", { name: "Budget" });
  await expect(picker).toHaveText("Pick a budget");
  await expect(page.getByText("No budget for today")).toBeVisible();
  await picker.click();
  await page.getByRole("option", { name: "Old" }).click();
  await expect(stat(page, "Spent")).toHaveText("€300.00");
  await expect(stat(page, "Earned")).toHaveText("€0.00");
  await shot("only-an-old-budget");
  ```

- **Runs out.** In a new household, earn 1,500 and spend 1,000 in 10 days. That is 100 a day, so the other 500 last 5 more days.

  ```js
  const { id: household_id } = await newHousehold();
  const [food, fun] = [id(), id()];
  await insert([
    [
      "category",
      {
        id: food,
        household_id,
        name: "Food",
        color: "#22c55e",
        icon: "coffee",
      },
    ],
    [
      "category",
      {
        id: fun,
        household_id,
        name: "Fun",
        color: "#8b5cf6",
        icon: "party-popper",
      },
    ],
    [
      "budget",
      { id: id(), household_id, start_date: day(-9), end_date: day(20) },
    ],
    [
      "transaction",
      { id: id(), kind: "income", household_id, amount: 150000, date: day(-9) },
    ],
    [
      "transaction",
      {
        kind: "spend",
        id: id(),
        household_id,
        category_id: food,
        amount: 75000,
        date: day(-9),
      },
    ],
    [
      "transaction",
      {
        kind: "spend",
        id: id(),
        household_id,
        category_id: fun,
        amount: 25000,
        date: day(-4),
      },
    ],
  ]);
  await page.goto("/analytics");
  await expect(stat(page, "Spent")).toHaveText("€1,000.00");
  const date = new Date(day(5)).toLocaleDateString("en", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
  await expect(stat(page, "Money runs out")).toHaveText(date);
  await expect(page.getByText("Earned €1,500.00")).toBeVisible();
  await shot("runs-out");
  ```

- **Tooltip.** Point at the right end of the chart. It says €3,000.00 at this pace.

  ```js
  const chart = page.getByRole("application", { name: "Spending pace" });
  const { width, height } = await chart.boundingBox();
  await chart.hover({ position: { x: width - 20, y: height / 2 } });
  await expect(page.getByText("At this pace · €3,000.00")).toBeVisible();
  await shot("tooltip");
  ```

- **Shares.** The list next to the pie has Food with 75% first, then Fun with 25%. Point at the right side of the pie: it says Food.

  ```js
  const shares = page
    .locator("main")
    .getByRole("listitem")
    .filter({ hasText: "%" });
  await expect(shares).toHaveText([
    /Food.*€750\.00.*75%/,
    /Fun.*€250\.00.*25%/,
  ]);
  const pie = page.getByRole("application", { name: "Spends by category" });
  const { width, height } = await pie.boundingBox();
  await pie.hover({ position: { x: width / 2 + 40, y: height / 2 } });
  await expect(page.getByText("Food · €750.00")).toBeVisible();
  ```

- **Bills.** Add a bill of 200 on the Bills page. The line for the money drops to 1,300, so it runs out 2 days sooner.

  ```js
  await page.getByRole("link", { name: "Bills" }).click();
  await page.getByRole("button", { name: "Add bill" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill("Power");
  await dialog.getByLabel("Amount (EUR)").fill("200");
  await dialog.getByRole("button", { name: "Add bill" }).click();
  await expect(
    page.getByRole("row").filter({ hasText: "Power" })
  ).toBeVisible();
  await page.getByRole("link", { name: "Analytics" }).click();
  await expect(page.getByText("Earned − to pay €1,300.00")).toBeVisible();
  const date = new Date(day(3)).toLocaleDateString("en", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
  await expect(stat(page, "Money runs out")).toHaveText(date);
  ```

- **Lasts.** Earn 2,000 more on the Transactions page. Now 300 are left on the last day.

  ```js
  await page.getByRole("link", { name: "Transactions" }).click();
  await page.getByRole("button", { name: "Add transaction" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByText("Income", { exact: true }).click();
  await dialog.getByLabel("Amount (EUR)").fill("2000");
  await dialog.getByRole("button", { name: "Add income" }).click();
  await expect(page.getByRole("cell", { name: "€2,000.00" })).toBeVisible();
  await page.getByRole("link", { name: "Analytics" }).click();
  await expect(page.locator("dl > div").nth(1)).toHaveText(
    /^Left on .*€300\.00$/
  );
  await shot("lasts");
  ```

- **Another budget.** Add a finished budget and one to come, and pick them. The finished one has 200 left on its last day. Its only dashed line is the flat one, `Earned €900.00`. It's still there after a reload. The one to come has nothing spent.

  ```js
  await insert([
    [
      "budget",
      {
        id: id(),
        household_id: household.id,
        name: "Before",
        start_date: day(-39),
        end_date: day(-10),
      },
    ],
    [
      "budget",
      {
        id: id(),
        household_id: household.id,
        name: "Next",
        start_date: day(21),
        end_date: day(50),
      },
    ],
    [
      "transaction",
      {
        kind: "income",
        id: id(),
        household_id: household.id,
        amount: 90000,
        date: day(-39),
      },
    ],
    [
      "transaction",
      {
        kind: "income",
        id: id(),
        household_id: household.id,
        amount: 80000,
        date: day(21),
      },
    ],
    [
      "transaction",
      {
        kind: "spend",
        id: id(),
        household_id: household.id,
        amount: 30000,
        date: day(-39),
      },
    ],
    [
      "transaction",
      {
        kind: "spend",
        id: id(),
        household_id: household.id,
        amount: 40000,
        date: day(-20),
      },
    ],
  ]);
  await page.goto("/analytics");
  const picker = page.getByRole("combobox", { name: "Budget" });
  await picker.click();
  await page.getByRole("option", { name: "Before" }).click();
  await expect(stat(page, "Spent")).toHaveText("€700.00");
  await expect(page.locator("dl > div").nth(1)).toHaveText(
    /^Left on .*€200\.00$/
  );
  await shot("finished-budget");
  await page.reload();
  await expect(picker).toHaveText("Before");
  await picker.click();
  await page.getByRole("option", { name: "Next" }).click();
  await expect(stat(page, "Spent")).toHaveText("€0.00");
  await shot("budget-to-come");
  await page.getByRole("link", { name: "Analytics" }).click();
  await expect(stat(page, "Spent")).toHaveText("€1,000.00");
  ```

- **Proof.** Spend 3,000 today on the Transactions page. Analytics says €700.00 overspent, in red, and the list has it as Uncategorized.

  ```js
  await page.getByRole("link", { name: "Transactions" }).click();
  await page.getByRole("button", { name: "Add transaction" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Amount (EUR)").fill("3000");
  await dialog.getByRole("button", { name: "Add spend" }).click();
  await expect(page.getByRole("cell", { name: "€3,000.00" })).toBeVisible();
  await page.getByRole("link", { name: "Analytics" }).click();
  await expect(stat(page, "Overspent")).toHaveText("€700.00");
  await expect(
    page
      .locator("main")
      .getByRole("listitem")
      .filter({ hasText: "Uncategorized" })
  ).toContainText("75%");
  return await shot("overspent");
  ```

## Gotchas

- `/analytics` follows the budget with today in it. Another one is in the address, as `?budget=<id>`. The link in the sidebar goes back to the current one, and so does choosing the current one in the list.
- When the budget in the address is gone, the page is the same as without one: the current budget, or `No budget for today`.
- `Spent` is what was spent through today. The list and the pie have the whole budget, so a spend with a date still to come is in them, but not in `Spent`. The dashed line, `Money runs out` and `Left on …` count it too. `Overspent` doesn't: it looks only at spends through today.
- `Overspent` can show with nothing spent, when the bills to pay are more than the income. There is no line for the money then.
- A bill counts only in budgets that end on or after the day it was added, so a new bill changes no finished budget.
- `Create budget` suggests dates right after the latest budget. When that one ended long ago, change the dates, or the page keeps saying `No budget for today`.
- A share under half a percent says `<1%`.
- Overview has the same `No budget for today` card. Wait for the `Analytics` heading before you use it.
- `shot` closes an open list, because a full-page picture resizes the window.
- Days before today without spends count too. The pace is the money spent, divided by the days since the start, today included.
- What a bill's spend costs counts as spent, but not toward the pace. That stays so when the bill is deleted, until the spend gets another bill and then `None`, or is saved as an income and then as a spend again.
- The charts are pictures. Read their numbers from the top of the card, the list or the tooltip, and look at the `shot`.
- The page is a separate download, so its first opening takes a moment longer. Wait for a number, not for a time.
- Without any income there is no limit, and the top of the card says `Earned €0.00`.
