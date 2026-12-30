import { beforeEach, describe, expect, it } from "vite-plus/test";

import {
  getBudgetBills,
  payBill,
  saveBill,
  saveBudgetBills,
  toPayTotal,
} from "#/features/bills";
import { shiftDays } from "#/testing/dates.ts";
import { beforeStatement, resetTestDb, sql } from "#/testing/db.ts";
import {
  addCategory,
  addCurrentBudget,
  addHousehold,
  addBudget,
  billId,
} from "#/testing/seed.ts";

import { listBudgets, saveBudget, saveBudgetLimits } from "./api.ts";

const toPayById = async () => {
  const budgets = await listBudgets();

  return Object.fromEntries(budgets.map((row) => [row.id, row.toPay]));
};

const names = async () => {
  const budgets = await sql("select name from budget order by start_date");

  return budgets.map(({ name }) => name);
};

const saved = async () =>
  await sql("select name, start_date, end_date from budget");

const limits = async () =>
  await sql(
    "select category_id as id, amount from budget_limit order by amount"
  );

const addFoodAndFun = async () => {
  const { householdId } = await addHousehold("a");
  const food = await addCategory(householdId, "food");
  const fun = await addCategory(householdId, "fun");
  await addBudget(householdId, "mine", "2020-01-01", "2020-01-31");
  await sql(
    "insert into budget_limit (budget_id, category_id, amount) values ('mine', ?, 500)",
    fun
  );

  return { food, fun };
};

describe("budgets on the server", () => {
  beforeEach(async () => {
    await resetTestDb();
  });

  describe("the budgets list", () => {
    it("adds up what was earned and spent on each budget's own days", async () => {
      const { householdId } = await addHousehold("a");
      await addBudget(householdId, "january", "2020-01-01", "2020-01-31");
      await addBudget(householdId, "february", "2020-02-01", "2020-02-29");

      await sql(
        `insert into "transaction" (id, household_id, kind, amount, date) values
         ('a', ?1, 'spend', 100, '2020-01-01'), ('b', ?1, 'spend', 20, '2020-01-31'),
         ('c', ?1, 'spend', 3, '2020-02-01'), ('d', ?1, 'spend', 9000, '2020-03-01'),
         ('e', ?1, 'income', 500, '2020-01-01'), ('f', ?1, 'income', 60, '2020-01-31'),
         ('g', ?1, 'income', 7, '2020-02-01'), ('h', ?1, 'income', 9000, '2020-03-01')`,
        householdId
      );

      await expect(listBudgets()).resolves.toMatchObject([
        { id: "february", earned: 7, spent: 3 },
        { id: "january", earned: 560, spent: 120 },
      ]);
    });

    it("has no To pay without bills", async () => {
      const { householdId } = await addHousehold("a");
      await addBudget(householdId, "old", "2020-01-01", "2020-01-31");

      await expect(toPayById()).resolves.toStrictEqual({ old: null });
    });

    it("shows what each budget's own bills still need, as its page does", async () => {
      const theirs = await addHousehold("b");
      await addCurrentBudget(theirs.householdId, "theirs");
      await saveBill({
        data: { name: "Rent", amount: 11_111, categoryId: null },
      });
      await payBill({ data: { billId: await billId("Rent") } });

      const { householdId } = await addHousehold("a");
      await addBudget(householdId, "old", "2020-01-01", "2020-01-31");
      const now = await addCurrentBudget(householdId, "now");
      await addBudget(
        householdId,
        "next",
        shiftDays(now.endDate, 1),
        shiftDays(now.endDate, 30)
      );
      await saveBill({ data: { name: "Gym", amount: 3000, categoryId: null } });
      await saveBill({
        data: { name: "Rent", amount: 50_000, categoryId: null },
      });
      const rent = await billId("Rent");
      await payBill({ data: { billId: rent } });
      await saveBudgetBills({
        data: { budgetId: "now", bills: [{ billId: rent, amount: 70_000 }] },
      });

      await expect(toPayById()).resolves.toStrictEqual({
        old: null,
        now: 23_000,
        next: 53_000,
      });

      const ofNow = await getBudgetBills({ data: { id: "now" } });
      const ofNext = await getBudgetBills({ data: { id: "next" } });

      expect(toPayTotal(ofNow ?? [])).toBe(23_000);
      expect(toPayTotal(ofNext ?? [])).toBe(53_000);
    });
  });

  describe("changing a part of a budget", () => {
    beforeEach(async () => {
      const { householdId } = await addHousehold("a");
      await addBudget(householdId, "mine", "2020-01-01", "2020-01-31");
    });

    it("keeps what someone else changed meanwhile", async () => {
      beforeStatement(/^update "budget"/u, async () => {
        await sql(
          "update budget set name = 'theirs', start_date = '2020-01-05'"
        );
      });

      await saveBudget({ data: { id: "mine", endDate: "2020-02-10" } });

      await expect(saved()).resolves.toStrictEqual([
        { name: "theirs", start_date: "2020-01-05", end_date: "2020-02-10" },
      ]);
    });

    it("takes an edit that changes nothing", async () => {
      await saveBudget({ data: { id: "mine" } });

      await expect(saved()).resolves.toStrictEqual([
        { name: "mine", start_date: "2020-01-01", end_date: "2020-01-31" },
      ]);
    });

    it("can take the name away", async () => {
      await saveBudget({ data: { id: "mine", name: "" } });

      await expect(saved()).resolves.toStrictEqual([
        { name: null, start_date: "2020-01-01", end_date: "2020-01-31" },
      ]);
    });

    it("refuses an end before the saved start, and a start after the saved end", async () => {
      await expect(
        saveBudget({ data: { id: "mine", endDate: "2019-12-31" } })
      ).rejects.toThrow("End can't be before start");
      await expect(
        saveBudget({ data: { id: "mine", startDate: "2020-02-01" } })
      ).rejects.toThrow("End can't be before start");
    });

    it("can make it a single day", async () => {
      await saveBudget({ data: { id: "mine", endDate: "2020-01-01" } });

      await expect(saved()).resolves.toMatchObject([
        { start_date: "2020-01-01", end_date: "2020-01-01" },
      ]);
    });

    it("refuses an end before a start that someone else just saved", async () => {
      beforeStatement(/^update "budget"/u, async () => {
        await sql("update budget set start_date = '2020-01-20'");
      });

      await expect(
        saveBudget({ data: { id: "mine", endDate: "2020-01-10" } })
      ).rejects.toThrow("Your budgets just changed. Try again.");
      await expect(saved()).resolves.toMatchObject([
        { start_date: "2020-01-20", end_date: "2020-01-31" },
      ]);
    });
  });

  it.each([
    { startDate: "0026-01-12", endDate: "2020-01-31" },
    { startDate: "2020-01-12", endDate: "9999-12-31" },
  ])("refuses the years of $startDate to $endDate", async (dates) => {
    await addHousehold("a");

    await expect(
      saveBudget({ data: { name: null, ...dates } })
    ).rejects.toThrow(/Invalid input/u);
    await expect(names()).resolves.toStrictEqual([]);
  });

  describe("saving limits", () => {
    it("changes only the limits it gets", async () => {
      const { food, fun } = await addFoodAndFun();

      const save = async (amount: number | null) => {
        await saveBudgetLimits({
          data: { budgetId: "mine", limits: [{ categoryId: food, amount }] },
        });
      };

      await save(3000);

      await expect(limits()).resolves.toStrictEqual([
        { id: fun, amount: 500 },
        { id: food, amount: 3000 },
      ]);

      await save(null);

      await expect(limits()).resolves.toStrictEqual([{ id: fun, amount: 500 }]);
    });

    it("refuses one for a category that is gone, unless it removes it", async () => {
      const { food, fun } = await addFoodAndFun();

      const save = async (amount: number | null) => {
        await saveBudgetLimits({
          data: {
            budgetId: "mine",
            limits: [
              { categoryId: food, amount: 3000 },
              { categoryId: "gone", amount },
            ],
          },
        });
      };

      await expect(save(4000)).rejects.toThrow(
        "A category no longer exists. Try again."
      );
      await expect(limits()).resolves.toStrictEqual([{ id: fun, amount: 500 }]);

      await save(null);

      await expect(limits()).resolves.toStrictEqual([
        { id: fun, amount: 500 },
        { id: food, amount: 3000 },
      ]);
    });
  });

  describe("saving a budget while someone else does", () => {
    const january = { startDate: "2020-01-01", endDate: "2020-01-31" };

    it("refuses a new budget with the same days", async () => {
      const { householdId } = await addHousehold("a");
      beforeStatement(/^insert into "budget"/u, async () => {
        await addBudget(householdId, "theirs", "2020-01-31", "2020-02-28");
      });

      await expect(
        saveBudget({ data: { name: "mine", ...january } })
      ).rejects.toThrow("These dates overlap theirs.");
      await expect(names()).resolves.toStrictEqual(["theirs"]);
    });

    it("refuses to move a budget onto the same days", async () => {
      const { householdId } = await addHousehold("a");
      await addBudget(householdId, "mine", "2019-12-01", "2019-12-31");
      beforeStatement(/^update "budget"/u, async () => {
        await addBudget(householdId, "theirs", "2020-01-31", "2020-02-28");
      });

      await expect(
        saveBudget({ data: { id: "mine", name: "mine", ...january } })
      ).rejects.toThrow("These dates overlap theirs.");
      await expect(
        sql("select start_date from budget where id = 'mine'")
      ).resolves.toStrictEqual([{ start_date: "2019-12-01" }]);
    });

    it("asks to try again when the other budget is gone already", async () => {
      const { householdId } = await addHousehold("a");
      beforeStatement(/^insert into "budget"/u, async () => {
        await addBudget(
          householdId,
          "theirs",
          january.startDate,
          january.endDate
        );
        beforeStatement(/^select .* from "budget"/u, async () => {
          await sql("delete from budget");
        });
      });

      await expect(
        saveBudget({ data: { name: "mine", ...january } })
      ).rejects.toThrow("Your budgets just changed. Try again.");
      await expect(names()).resolves.toStrictEqual([]);
    });

    it("saves nothing when a limit it copies can't be saved", async () => {
      const { householdId } = await addHousehold("a");
      const food = await addCategory(householdId, "food");
      await addBudget(householdId, "before", "2019-12-01", "2019-12-31");
      await sql(
        "insert into budget_limit (budget_id, category_id, amount) values ('before', ?, 3000)",
        food
      );
      beforeStatement(/^insert into "budget_limit"/u, async () => {
        await sql("delete from category");
      });

      await expect(
        saveBudget({ data: { name: "mine", ...january } })
      ).rejects.toThrow(/FOREIGN KEY/u);
      await expect(names()).resolves.toStrictEqual(["before"]);
    });

    it("says so when the budget is gone", async () => {
      await addHousehold("a");

      await expect(
        saveBudget({ data: { id: "gone", name: null, ...january } })
      ).rejects.toThrow("This budget no longer exists.");
    });

    it("allows the same days in another household, and the day right after", async () => {
      const other = await addHousehold("b");
      await addBudget(
        other.householdId,
        "other household",
        january.startDate,
        january.endDate
      );
      const { householdId } = await addHousehold("a");
      await addBudget(householdId, "before", "2019-12-01", "2019-12-31");

      await saveBudget({ data: { name: "mine", ...january } });

      await expect(names()).resolves.toStrictEqual([
        "before",
        "other household",
        "mine",
      ]);
    });
  });
});
