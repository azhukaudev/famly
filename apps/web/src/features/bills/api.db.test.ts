import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";

import { deleteBudget, saveBudget } from "#/features/budgets";
import { todayUtc } from "#/features/budgets/server";
import { saveTransaction } from "#/features/transactions";
import { shiftDays } from "#/testing/dates.ts";
import { beforeStatement, resetTestDb, sql } from "#/testing/db.ts";
import {
  addCategory,
  addCurrentBudget,
  addHousehold,
  addBudget,
  billId,
} from "#/testing/seed.ts";

import {
  deleteBill,
  getCurrentBills,
  getBudgetBills,
  listBills,
  payBill,
  saveBill,
  saveBudgetBills,
} from "./api.ts";

const addBill = async (
  name: string,
  amount: number,
  categoryId: string | null = null
) => {
  await saveBill({ data: { name, amount, categoryId } });

  return await billId(name);
};

const currentBill = async (id: string) => {
  const bills = await getCurrentBills();

  return bills?.find((row) => row.id === id);
};

const spends = async () =>
  await sql(
    'select kind, amount, bill_id as billId, category_id as categoryId, note, date from "transaction" order by amount desc'
  );

const setUp = async () => {
  const a = await addHousehold("a");
  const budget = await addCurrentBudget(a.householdId);
  const category = await addCategory(a.householdId, "a-housing");
  const rent = await addBill("Rent", 50_000);

  const b = await addHousehold("b");
  const ownBudget = await addCurrentBudget(b.householdId);

  return { budget, category, rent, ownBudget };
};

describe("bills on the server", () => {
  beforeEach(async () => {
    await resetTestDb();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("Paid", () => {
    it("logs the spend on the day of the click, also when midnight passes", async () => {
      const { householdId } = await addHousehold("a");
      await addCurrentBudget(householdId);
      const rent = await addBill("Rent", 50_000);
      const today = todayUtc();
      vi.useFakeTimers({
        toFake: ["Date"],
        now: new Date(`${today}T23:59:59Z`),
      });
      beforeStatement(/from "budget"/u, async () => {
        await Promise.resolve(
          vi.setSystemTime(new Date(`${shiftDays(today, 1)}T00:00:01Z`))
        );
      });

      await payBill({ data: { billId: rent } });

      expect(todayUtc()).toBe(shiftDays(today, 1));
      await expect(spends()).resolves.toMatchObject([{ date: today }]);
    });

    it("logs one spend for the bill, even when clicked six times at once", async () => {
      const { householdId } = await addHousehold("a");
      await addCurrentBudget(householdId);
      const housing = await addCategory(householdId, "housing");
      const rent = await addBill("Rent", 50_000, housing);

      await Promise.all(
        Array.from({ length: 6 }, async () => {
          await payBill({ data: { billId: rent } });
        })
      );

      await expect(spends()).resolves.toStrictEqual([
        {
          kind: "spend",
          amount: 50_000,
          billId: rent,
          categoryId: housing,
          note: "Rent",
          date: todayUtc(),
        },
      ]);
      await expect(currentBill(rent)).resolves.toMatchObject({
        paidAmount: 50_000,
        left: 0,
      });
    });

    it("logs only what a part-paid bill still needs", async () => {
      const { householdId } = await addHousehold("a");
      const budget = await addCurrentBudget(householdId);
      const rent = await addBill("Rent", 50_000);
      await payBill({ data: { billId: rent } });

      await saveBudgetBills({
        data: {
          budgetId: budget.id,
          bills: [{ billId: rent, amount: 70_000 }],
        },
      });

      await expect(currentBill(rent)).resolves.toMatchObject({
        amount: 70_000,
        paidAmount: 50_000,
        left: 20_000,
      });

      await payBill({ data: { billId: rent } });
      await payBill({ data: { billId: rent } });

      await expect(spends()).resolves.toMatchObject([
        { amount: 50_000 },
        { amount: 20_000 },
      ]);
    });

    it("logs only what is left when someone else pays a part mid-click", async () => {
      const { householdId } = await addHousehold("a");
      await addCurrentBudget(householdId);
      const rent = await addBill("Rent", 50_000);
      beforeStatement(/^insert into "transaction"/u, async () => {
        await sql(
          `insert into "transaction" (id, household_id, kind, amount, date, bill_id)
           values ('part', ?, 'spend', 15000, ?, ?)`,
          householdId,
          todayUtc(),
          rent
        );
      });

      await payBill({ data: { billId: rent } });

      await expect(
        sql('select amount from "transaction" order by amount')
      ).resolves.toStrictEqual([{ amount: 15_000 }, { amount: 35_000 }]);
    });

    it("asks to try again when the bill is deleted mid-click", async () => {
      const { householdId } = await addHousehold("a");
      await addCurrentBudget(householdId);
      const rent = await addBill("Rent", 50_000);

      beforeStatement(/^insert into "transaction"/u, async () => {
        await sql("delete from bill where id = ?", rent);
      });

      await expect(payBill({ data: { billId: rent } })).rejects.toThrow(
        "This bill just changed. Try again."
      );
      await expect(spends()).resolves.toStrictEqual([]);
    });

    it("asks to try again when the bill's category is deleted mid-click", async () => {
      const { householdId } = await addHousehold("a");
      await addCurrentBudget(householdId);
      const housing = await addCategory(householdId, "housing");
      const rent = await addBill("Rent", 50_000, housing);

      beforeStatement(/^insert into "transaction"/u, async () => {
        await sql("delete from category where id = ?", housing);
      });

      await expect(payBill({ data: { billId: rent } })).rejects.toThrow(
        "This bill just changed. Try again."
      );
      await expect(spends()).resolves.toStrictEqual([]);
    });

    it("doesn't blame the bill when saving fails for another reason", async () => {
      const { householdId } = await addHousehold("a");
      await addCurrentBudget(householdId);
      const rent = await addBill("Rent", 50_000);

      beforeStatement(/^insert into "transaction"/u, async () => {
        await Promise.reject(new Error("disk full"));
      });

      await expect(payBill({ data: { billId: rent } })).rejects.not.toThrow(
        "This bill just changed. Try again."
      );
      await expect(spends()).resolves.toStrictEqual([]);
    });

    it("needs a budget for today", async () => {
      const { householdId } = await addHousehold("a");
      await addBudget(householdId, "old", "2020-01-01", "2020-01-31");
      const rent = await addBill("Rent", 50_000);

      await expect(payBill({ data: { billId: rent } })).rejects.toThrow(
        "There's no budget for today."
      );
    });
  });

  describe("editing a bill", () => {
    it("changes its name, usual amount and category", async () => {
      const { householdId } = await addHousehold("a");
      const housing = await addCategory(householdId, "housing");
      const rent = await addBill("Rent", 50_000);
      const gym = await addBill("Gym", 3000);

      await saveBill({
        data: { id: rent, name: "Flat", amount: 55_000, categoryId: housing },
      });

      await expect(listBills()).resolves.toMatchObject([
        { id: rent, name: "Flat", amount: 55_000, categoryId: housing },
        { id: gym, name: "Gym", amount: 3000, categoryId: null },
      ]);
    });
  });

  describe("a bill's budgets", () => {
    it("leaves out budgets that ended before the bill was added", async () => {
      const { householdId } = await addHousehold("a");

      const old = await addBudget(
        householdId,
        "old",
        "2020-01-01",
        "2020-01-31"
      );

      await addCurrentBudget(householdId);
      const rent = await addBill("Rent", 50_000);

      await expect(
        getBudgetBills({ data: { id: old.id } })
      ).resolves.toStrictEqual([]);
      await expect(currentBill(rent)).resolves.toMatchObject({
        amount: 50_000,
        left: 50_000,
      });
    });

    it("counts a spend in the budget its date is in, so moving it moves the payment", async () => {
      const { householdId } = await addHousehold("a");
      const now = await addCurrentBudget(householdId);

      const next = await addBudget(
        householdId,
        "next",
        shiftDays(now.endDate, 1),
        shiftDays(now.endDate, 30)
      );

      const rent = await addBill("Rent", 50_000);
      await payBill({ data: { billId: rent } });
      const [paid] = await sql('select id from "transaction"');

      await saveTransaction({
        data: {
          id: String(paid?.id),
          kind: "spend",
          amount: 50_000,
          categoryId: null,
          date: next.startDate,
          note: "Rent",
          billId: rent,
        },
      });

      await expect(currentBill(rent)).resolves.toMatchObject({
        paidAmount: null,
        left: 50_000,
      });
      await expect(
        getBudgetBills({ data: { id: next.id } })
      ).resolves.toMatchObject([{ id: rent, paidAmount: 50_000, left: 0 }]);
    });

    it("saves many budget amounts at once within D1's limits", async () => {
      const { householdId } = await addHousehold("a");
      const budget = await addCurrentBudget(householdId);

      const ids = await Promise.all(
        Array.from(
          { length: 120 },
          async (_, index) => await addBill(`Bill ${index}`, 1000)
        )
      );

      await saveBudgetBills({
        data: {
          budgetId: budget.id,
          bills: ids.map((bill, index) => ({
            billId: bill,
            amount: 2000 + index,
          })),
        },
      });

      await expect(
        sql("select count(*) as rows from budget_bill")
      ).resolves.toStrictEqual([{ rows: 120 }]);

      await saveBudgetBills({
        data: {
          budgetId: budget.id,
          bills: ids.map((bill, index) => ({
            billId: bill,
            amount: index % 2 === 0 ? 5000 : null,
          })),
        },
      });

      await expect(
        sql(
          "select count(*) as rows, min(amount) as low, max(amount) as high from budget_bill"
        )
      ).resolves.toStrictEqual([{ rows: 60, low: 5000, high: 5000 }]);
    });
  });

  describe("re-creating", () => {
    it("a budget keeps its bills paid, so Paid doesn't log them twice", async () => {
      const { householdId } = await addHousehold("a");
      const budget = await addCurrentBudget(householdId);
      const rent = await addBill("Rent", 50_000);
      await payBill({ data: { billId: rent } });

      await deleteBudget({ data: { id: budget.id } });
      await saveBudget({
        data: {
          name: null,
          startDate: budget.startDate,
          endDate: budget.endDate,
        },
      });

      await expect(currentBill(rent)).resolves.toMatchObject({
        paidAmount: 50_000,
        left: 0,
      });

      await payBill({ data: { billId: rent } });

      await expect(spends()).resolves.toHaveLength(1);
    });

    it("a bill starts it unpaid, and linking the old spend pays it again", async () => {
      const { householdId } = await addHousehold("a");
      await addCurrentBudget(householdId);
      const oldRent = await addBill("Rent", 50_000);
      await payBill({ data: { billId: oldRent } });
      await deleteBill({ data: { id: oldRent } });

      const rent = await addBill("Rent", 50_000);

      await expect(currentBill(rent)).resolves.toMatchObject({
        paidAmount: null,
        left: 50_000,
      });

      const [paid] = await sql('select id from "transaction"');
      await saveTransaction({
        data: {
          id: String(paid?.id),
          kind: "spend",
          amount: 50_000,
          categoryId: null,
          date: todayUtc(),
          note: "Rent",
          billId: rent,
        },
      });

      await expect(currentBill(rent)).resolves.toMatchObject({
        paidAmount: 50_000,
        left: 0,
      });
    });
  });

  describe("deleting a bill", () => {
    it("keeps its spends but unlinks them, and drops its budget amounts", async () => {
      const { householdId } = await addHousehold("a");
      const budget = await addCurrentBudget(householdId);
      const rent = await addBill("Rent", 50_000);
      await payBill({ data: { billId: rent } });
      await payBill({ data: { billId: await addBill("Water", 700) } });
      await sql(
        `insert into "transaction" (id, household_id, kind, amount, date) values ('loose', ?, 'spend', 600, ?)`,
        householdId,
        budget.startDate
      );
      await saveBudgetBills({
        data: {
          budgetId: budget.id,
          bills: [{ billId: rent, amount: 60_000 }],
        },
      });

      await deleteBill({ data: { id: rent } });

      const [paid] = await spends();

      expect(paid).toMatchObject({ amount: 50_000, billId: null });
      await expect(
        sql("select count(*) as rows from budget_bill")
      ).resolves.toStrictEqual([{ rows: 0 }]);
      await expect(
        sql(
          'select amount, paid_deleted_bill as marked from "transaction" order by amount desc'
        )
      ).resolves.toStrictEqual([
        { amount: 50_000, marked: 1 },
        { amount: 700, marked: 0 },
        { amount: 600, marked: 0 },
      ]);
    });
  });

  describe("bill names", () => {
    it("are unique within a household, not across households", async () => {
      await addHousehold("a");
      await addBill("Rent", 50_000);

      await expect(addBill("Rent", 1000)).rejects.toThrow(
        'A bill named "Rent" already exists.'
      );

      await addHousehold("b");

      await expect(addBill("Rent", 1000)).resolves.toBeTypeOf("string");
    });
  });

  it("refuses an amount for a bill that is gone, unless it removes it", async () => {
    const { householdId } = await addHousehold("a");
    const { id: budgetId } = await addCurrentBudget(householdId);
    const rent = await addBill("Rent", 50_000);

    const save = async (amount: number | null) => {
      await saveBudgetBills({
        data: {
          budgetId,
          bills: [
            { billId: rent, amount: 700 },
            { amount, billId: "gone" },
          ],
        },
      });
    };

    await expect(save(800)).rejects.toThrow(
      "A bill no longer exists. Try again."
    );
    await expect(currentBill(rent)).resolves.toMatchObject({ override: null });

    await save(null);

    await expect(currentBill(rent)).resolves.toMatchObject({ override: 700 });
  });

  describe("another household", () => {
    it("can't see a household's bills", async () => {
      const { budget } = await setUp();

      await expect(listBills()).resolves.toStrictEqual([]);
      await expect(
        getBudgetBills({ data: { id: budget.id } })
      ).resolves.toBeNull();
    });

    it("gets an error when changing or paying a household's bills", async () => {
      const { budget, category, rent } = await setUp();

      await expect(
        saveBill({
          data: { id: rent, name: "Mine", amount: 1, categoryId: null },
        })
      ).rejects.toThrow("This bill no longer exists.");
      await expect(
        saveBill({ data: { name: "Gym", amount: 1, categoryId: category } })
      ).rejects.toThrow("This category no longer exists.");
      await expect(payBill({ data: { billId: rent } })).rejects.toThrow(
        "This bill no longer exists."
      );
      await expect(
        saveBudgetBills({
          data: { budgetId: budget.id, bills: [{ billId: rent, amount: 1 }] },
        })
      ).rejects.toThrow("This budget no longer exists.");
    });

    it("changes nothing with a household's bill in a budget of its own", async () => {
      const { rent, ownBudget } = await setUp();

      await expect(
        saveBudgetBills({
          data: {
            budgetId: ownBudget.id,
            bills: [{ billId: rent, amount: 1 }],
          },
        })
      ).rejects.toThrow("A bill no longer exists. Try again.");

      await deleteBill({ data: { id: rent } });

      await expect(sql("select name, amount from bill")).resolves.toStrictEqual(
        [{ name: "Rent", amount: 50_000 }]
      );
      await expect(
        sql("select count(*) as rows from budget_bill")
      ).resolves.toStrictEqual([{ rows: 0 }]);
      await expect(spends()).resolves.toStrictEqual([]);
    });
  });
});
