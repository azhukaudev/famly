# Categories

A category says what a spend was for, like Groceries. Each has a name, a color and an icon, and the household shares them. They appear on spends, bills, limits and the Analytics pie, so a change here has to show there too.

## Sub-features

- `category-add` makes a category with a name, a color and an icon.
- `category-name` refuses an empty name, and one the household already has.
- `category-use` offers the category for spends and bills. `Paid` gives the spend the bill's category. Choosing a bill for a spend by hand doesn't. `Uncategorized` takes a category off again.
- `category-edit` changes its name and look everywhere.
- `category-delete` removes it with its limits, and keeps its spends and bills as Uncategorized.

## How to get to it (user POV)

- Choose `Categories` in the sidebar, then `Add category`.
- Choose the pencil or the trash can on a row.
- Pick one under `Category` when you add or change a spend or a bill.
- Open a budget: its Limits card has a field per category.

## Driving it with famly.ts

Preconditions:

- `famly.ts doctor <run>` says `READY`.
- The first step makes a new household without categories, with a budget around today.

- **Add.** Send the dialog without a name: it asks for one. Then add Pets, in teal with a dog. The row appears.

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
  ]);
  await page.goto("/");
  await page.getByRole("link", { name: "Categories" }).click();
  await expect(page.getByText("No categories yet.")).toBeVisible();
  await page.getByRole("button", { name: "Add category" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Add category" }).click();
  await expect(dialog.getByText("Enter a name")).toBeVisible();
  await dialog.getByLabel("Name").fill("Pets");
  await pick(page, "#14b8a6");
  await pick(page, "dog");
  await shot("add-category");
  await dialog.getByRole("button", { name: "Add category" }).click();
  await expect(
    page.getByRole("cell", { name: "Pets", exact: true })
  ).toBeVisible();
  expect(
    await sql(
      "select name, color, icon from category where household_id = ?",
      household_id
    )
  ).toEqual([{ name: "Pets", color: "#14b8a6", icon: "dog" }]);
  ```

- **Same name.** Add another Pets. The dialog says it exists, and nothing is saved.

  ```js
  await page.getByRole("button", { name: "Add category" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill("Pets");
  await dialog.getByRole("button", { name: "Add category" }).click();
  await expect(
    dialog.getByText('A category named "Pets" already exists.')
  ).toBeVisible();
  await shot("same-name");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  expect(
    await sql("select id from category where household_id = ?", household.id)
  ).toHaveLength(1);
  ```

- **Use it for a spend.** Add a spend of 10 and pick Pets. The row shows it.

  ```js
  await page.getByRole("link", { name: "Transactions" }).click();
  await page.getByRole("button", { name: "Add transaction" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Amount (EUR)").fill("10");
  await dialog.getByLabel("Category").click();
  await page.getByRole("option", { name: "Pets" }).click();
  await dialog.getByRole("button", { name: "Add spend" }).click();
  await expect(
    page.getByRole("row").filter({ hasText: "€10.00" })
  ).toContainText("Pets");
  ```

- **Use it for a bill.** Add a bill called Vet for 30 and pick Pets. The row shows it.

  ```js
  await page.getByRole("link", { name: "Bills" }).click();
  await page.getByRole("button", { name: "Add bill" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill("Vet");
  await dialog.getByLabel("Amount (EUR)").fill("30");
  await dialog.getByLabel("Category").click();
  await page.getByRole("option", { name: "Pets" }).click();
  await dialog.getByRole("button", { name: "Add bill" }).click();
  await expect(page.getByRole("row").filter({ hasText: "Vet" })).toContainText(
    "Pets"
  );
  ```

- **Give it a limit.** Open the budget and set 50 for Pets. The Limits card on Overview shows 10.00 of 50.00.

  ```js
  await page.getByRole("link", { name: "Budgets" }).click();
  await page.getByRole("link", { name: "Now" }).click();
  await page.getByLabel("Pets limit").fill("50");
  await page.getByRole("button", { name: "Save limits" }).click();
  await expect(
    page.getByRole("button", { name: "Save limits" })
  ).toBeDisabled();
  await page.getByRole("link", { name: "Overview" }).click();
  await expect(page.getByText(/^10\.00 of 50\.00/)).toBeVisible();
  await shot("limit-before-edit");
  ```

- **Edit.** The dialog opens with the saved name and look. Rename it to Animals, in pink with a cat. The spend and Analytics follow.

  ```js
  await page.getByRole("link", { name: "Categories" }).click();
  await page.getByRole("button", { name: "Edit Pets" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Name")).toHaveValue("Pets");
  await expect(dialog.getByRole("radio", { name: "#14b8a6" })).toBeChecked();
  await expect(dialog.getByRole("radio", { name: "dog" })).toBeChecked();
  await dialog.getByLabel("Name").fill("Animals");
  await pick(page, "#ec4899");
  await pick(page, "cat");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(
    page.getByRole("cell", { name: "Animals", exact: true })
  ).toBeVisible();
  await shot("edited");
  expect(
    await sql(
      "select name, color, icon from category where household_id = ?",
      household.id
    )
  ).toEqual([{ name: "Animals", color: "#ec4899", icon: "cat" }]);
  await page.getByRole("link", { name: "Transactions" }).click();
  await expect(
    page.getByRole("row").filter({ hasText: "€10.00" })
  ).toContainText("Animals");
  await page.getByRole("link", { name: "Analytics" }).click();
  await expect(
    page.locator("main").getByRole("listitem").filter({ hasText: "Animals" })
  ).toContainText("100%");
  await shot("new-look-on-analytics");
  ```

- **Rename to a taken name.** Add Zoo, then rename it to Animals with spaces around it. The dialog says it exists. Delete Zoo again.

  ```js
  await page.getByRole("link", { name: "Categories" }).click();
  await page.getByRole("button", { name: "Add category" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill("Zoo");
  await dialog.getByRole("button", { name: "Add category" }).click();
  await page.getByRole("button", { name: "Edit Zoo" }).click();
  await dialog.getByLabel("Name").fill(" Animals ");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(
    dialog.getByText('A category named "Animals" already exists.')
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "Delete Zoo" }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Delete" })
    .click();
  await expect(
    page.getByRole("cell", { name: "Zoo", exact: true })
  ).toBeHidden();
  ```

- **Pay the bill.** Choose `Paid` for Vet on Overview. The spend it logs is for Animals too.

  ```js
  await page.getByRole("link", { name: "Overview" }).click();
  await page.getByRole("button", { name: "Mark Vet paid" }).click();
  await expect(
    page.getByRole("button", { name: "Mark Vet paid" })
  ).toBeHidden();
  await page.getByRole("link", { name: "Transactions" }).click();
  await expect(
    page.getByRole("row").filter({ hasText: "€30.00" })
  ).toContainText("Animals");
  ```

- **Deleted by someone else.** Open Zoo for editing while another browser deletes it. Saving says it's gone.

  ```js
  await insert([
    ["category", { id: id(), household_id: household.id, name: "Zoo" }],
  ]);
  await page.goto("/categories");
  await page.getByRole("button", { name: "Edit Zoo" }).click();
  const other = await person("Second browser");
  await other.goto("/sign-in");
  await signIn(other, household.email, PASSWORD);
  await other.getByRole("link", { name: "Categories" }).click();
  await other.getByRole("button", { name: "Delete Zoo" }).click();
  await other
    .getByRole("alertdialog")
    .getByRole("button", { name: "Delete" })
    .click();
  await expect(
    other.getByRole("cell", { name: "Zoo", exact: true })
  ).toBeHidden();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(
    dialog.getByText("This category no longer exists.")
  ).toBeVisible();
  await shot("deleted-by-someone-else");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await page.goto("/categories");
  ```

- **Delete.** The question says what happens to the spends. `Cancel` keeps the category, `Delete` removes it.

  ```js
  await page.getByRole("link", { name: "Categories" }).click();
  const question = page.getByRole("alertdialog");
  await page.getByRole("button", { name: "Delete Animals" }).click();
  await expect(question).toContainText(
    "Its spends stay, and show as Uncategorized."
  );
  await shot("delete-question");
  await question.getByRole("button", { name: "Cancel" }).click();
  await expect(
    page.getByRole("cell", { name: "Animals", exact: true })
  ).toBeVisible();
  await page.getByRole("button", { name: "Delete Animals" }).click();
  await question.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("No categories yet.")).toBeVisible();
  ```

- **Proof.** Both spends and the bill are still there, as Uncategorized. The limit is gone.

  ```js
  await page.getByRole("link", { name: "Bills" }).click();
  await expect(page.getByRole("row").filter({ hasText: "Vet" })).toContainText(
    "Uncategorized"
  );
  await page.getByRole("link", { name: "Overview" }).click();
  await expect(page.getByText("No limits yet.")).toBeVisible();
  await page.getByRole("link", { name: "Transactions" }).click();
  await expect(
    page.getByRole("row").filter({ hasText: "€10.00" })
  ).toContainText("Uncategorized");
  expect(
    await sql(
      'select (select count(*) from "transaction" where household_id = f.id and category_id is null) as spends, (select count(*) from bill where household_id = f.id and category_id is null) as bills, (select count(*) from budget_limit l join budget b on b.id = l.budget_id where b.household_id = f.id) as limits from household f where f.id = ?',
      household.id
    )
  ).toEqual([{ spends: 2, bills: 1, limits: 0 }]);
  return await shot("spend-stays");
  ```

## Gotchas

- A household made on the page starts with 6 categories. One from `newHousehold()` has none. [Account and household](./account-and-household.md) checks the 6.
- The color and icon radios are hidden behind their labels, so clicking the radio itself does nothing. Use `pick`.
- Colors are named by their code (`#14b8a6`), icons by their Lucide name (`dog`, `shopping-cart`).
- Names are the same only when upper and lower case match too: `Pets` and `pets` can both exist. Spaces around a name are cut first.
- On a row or a chart, a color or an icon is only visible in the `shot`. What was saved can also be checked with `sql`, or by the radios in the edit dialog.
