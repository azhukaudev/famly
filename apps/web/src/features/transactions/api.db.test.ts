import { beforeEach, describe, expect, it } from "vite-plus/test";

import { saveBill } from "#/features/bills";
import { todayUtc } from "#/features/periods/server";
import { beforeStatement, resetTestDb, sql } from "#/testing/db.ts";
import { addCategory, addHousehold, billId } from "#/testing/seed.ts";
import { signInAs } from "#/testing/session.ts";

import { deleteTransaction, listTransactions, saveTransaction } from "./api.ts";

const addRent = async (name = "Rent") => {
  await saveBill({ data: { name, amount: 50_000, categoryId: null } });

  return await billId(name);
};

const spend = (fields: {
  id?: string;
  billId?: string | null;
  categoryId?: string | null;
}) => ({
  kind: "spend" as const,
  amount: 1000,
  categoryId: null,
  billId: null,
  date: todayUtc(),
  note: null,
  ...fields,
});

const income = (fields: { id?: string; note?: string | null }) => ({
  kind: "income" as const,
  amount: 2000,
  date: todayUtc(),
  note: null,
  ...fields,
});

const onlyId = async () => {
  const [row] = await sql('select id from "transaction"');

  return String(row?.id);
};

const links = async () =>
  await sql(
    'select kind, category_id as category, bill_id as bill, paid_deleted_bill as paidDeletedBill from "transaction"'
  );

const plain = { category: null, bill: null, paidDeletedBill: 0 };

const markAsPaidDeletedBill = async () => {
  await sql(
    "update \"transaction\" set bill_id = null, paid_deleted_bill = 1 where kind = 'spend'"
  );
};

describe("transactions on the server", () => {
  beforeEach(async () => {
    await resetTestDb();
  });

  describe("adding one", () => {
    it("keeps what was entered, and who added it", async () => {
      const { householdId } = await addHousehold("a");
      const food = await addCategory(householdId, "food");

      await saveTransaction({
        data: { ...spend({ categoryId: food }), note: " Lunch " },
      });

      const { rows } = await listTransactions({ data: { after: null } });

      expect(rows).toMatchObject([
        {
          kind: "spend",
          amount: 1000,
          date: todayUtc(),
          note: "Lunch",
          categoryName: "food",
          addedBy: "a",
        },
      ]);
    });

    it("takes an empty note for none", async () => {
      await addHousehold("a");

      await saveTransaction({ data: income({ note: "" }) });

      await expect(
        sql('select kind, note from "transaction"')
      ).resolves.toStrictEqual([{ kind: "income", note: null }]);
    });

    it("refuses another household's category", async () => {
      const { householdId } = await addHousehold("a");
      const food = await addCategory(householdId, "food");
      await addHousehold("b");

      await expect(
        saveTransaction({ data: spend({ categoryId: food }) })
      ).rejects.toThrow("This category no longer exists.");
      await expect(links()).resolves.toStrictEqual([]);
    });
  });

  describe("linking a spend to a bill", () => {
    it("links, and unlinks with null", async () => {
      await addHousehold("a");
      const rent = await addRent();

      await saveTransaction({ data: spend({ billId: rent }) });

      await expect(links()).resolves.toMatchObject([{ bill: rent }]);

      await saveTransaction({ data: spend({ id: await onlyId() }) });

      await expect(links()).resolves.toMatchObject([{ bill: null }]);
    });

    it("forgets the deleted bill it paid once it's linked to another one", async () => {
      await addHousehold("a");
      await saveTransaction({ data: spend({ billId: await addRent() }) });
      await markAsPaidDeletedBill();
      const id = await onlyId();

      await saveTransaction({ data: spend({ id }) });

      await expect(links()).resolves.toMatchObject([{ paidDeletedBill: 1 }]);

      await saveTransaction({
        data: spend({ id, billId: await addRent("New rent") }),
      });
      await saveTransaction({ data: spend({ id }) });

      await expect(links()).resolves.toStrictEqual([
        { kind: "spend", ...plain },
      ]);
    });

    it("refuses another household's bill", async () => {
      await addHousehold("a");
      const rent = await addRent();
      await addHousehold("b");

      await expect(
        saveTransaction({ data: spend({ billId: rent }) })
      ).rejects.toThrow("This bill no longer exists.");
      await expect(links()).resolves.toStrictEqual([]);
    });
  });

  describe("changing the kind", () => {
    it("clears the category and the bill when a spend becomes an income", async () => {
      const { householdId } = await addHousehold("a");
      const food = await addCategory(householdId, "food");
      await saveTransaction({
        data: spend({ categoryId: food, billId: await addRent() }),
      });

      await saveTransaction({ data: income({ id: await onlyId() }) });

      await expect(links()).resolves.toStrictEqual([
        { kind: "income", ...plain },
      ]);
    });

    it("clears the deleted bill's mark when a spend becomes an income", async () => {
      await addHousehold("a");
      await saveTransaction({ data: spend({}) });
      await markAsPaidDeletedBill();

      await saveTransaction({ data: income({ id: await onlyId() }) });

      await expect(links()).resolves.toStrictEqual([
        { kind: "income", ...plain },
      ]);
    });

    it("gives an income a category and a bill when it becomes a spend", async () => {
      const { householdId } = await addHousehold("a");
      const food = await addCategory(householdId, "food");
      const rent = await addRent();
      await saveTransaction({ data: income({}) });

      await saveTransaction({
        data: spend({ id: await onlyId(), categoryId: food, billId: rent }),
      });

      await expect(links()).resolves.toStrictEqual([
        { kind: "spend", category: food, bill: rent, paidDeletedBill: 0 },
      ]);
    });
  });

  describe("the table itself", () => {
    it.each([
      { column: "category_id", refused: "food" },
      { column: "bill_id", refused: "rent" },
      { column: "paid_deleted_bill", refused: 1 },
    ])("refuses an income with a $column", async ({ column, refused }) => {
      const { householdId } = await addHousehold("a");
      await addCategory(householdId, "food");
      await sql(
        "insert into bill (id, household_id, name, amount) values ('rent', ?, 'Rent', 1)",
        householdId
      );

      const insert = async (kind: string) =>
        await sql(
          `insert into "transaction" (id, household_id, kind, amount, date, ${column}) values (?, ?, ?, 1, '2026-12-01', ?)`,
          kind,
          householdId,
          kind,
          refused
        );

      await insert("spend");

      await expect(insert("income")).rejects.toThrow(
        "transaction_income_is_plain"
      );
    });

    it.each([
      { kind: "transfer", amount: 1, rule: "transaction_kind" },
      { kind: "income", amount: 0, rule: "transaction_amount_positive" },
    ])("refuses $amount cents of $kind", async ({ kind, amount, rule }) => {
      const { householdId } = await addHousehold("a");

      await expect(
        sql(
          `insert into "transaction" (id, household_id, kind, amount, date) values ('a', ?, ?, ?, '2026-12-01')`,
          householdId,
          kind,
          amount
        )
      ).rejects.toThrow(rule);
    });
  });

  describe("another household's transaction", () => {
    it("can't be changed or deleted", async () => {
      const { userId } = await addHousehold("a");
      await saveTransaction({ data: income({ note: "Salary" }) });
      const id = await onlyId();
      await addHousehold("b");

      await expect(
        saveTransaction({ data: income({ id, note: "Mine" }) })
      ).rejects.toThrow("This transaction no longer exists.");

      await deleteTransaction({ data: { id } });
      signInAs(userId);

      await expect(
        listTransactions({ data: { after: null } })
      ).resolves.toMatchObject({ rows: [{ id, note: "Salary" }] });
    });
  });

  it("deletes only the one asked for", async () => {
    await addHousehold("a");
    await saveTransaction({ data: income({}) });
    const id = await onlyId();
    await saveTransaction({ data: spend({}) });

    await deleteTransaction({ data: { id } });

    await expect(links()).resolves.toStrictEqual([{ kind: "spend", ...plain }]);
  });

  describe("saving a spend while its bill or category is deleted", () => {
    it("asks to try again when the bill goes", async () => {
      await addHousehold("a");
      const rent = await addRent();

      beforeStatement(/^insert into "transaction"/u, async () => {
        await sql("delete from bill where id = ?", rent);
      });

      await expect(
        saveTransaction({ data: spend({ billId: rent }) })
      ).rejects.toThrow("This bill or category just changed. Try again.");
      await expect(links()).resolves.toStrictEqual([]);
    });

    it("asks to try again when the category goes during an edit", async () => {
      const { householdId } = await addHousehold("a");
      const food = await addCategory(householdId, "food");
      await saveTransaction({ data: spend({}) });
      const id = await onlyId();

      beforeStatement(/^update "transaction"/u, async () => {
        await sql("delete from category where id = ?", food);
      });

      await expect(
        saveTransaction({ data: spend({ id, categoryId: food }) })
      ).rejects.toThrow("This bill or category just changed. Try again.");
      await expect(links()).resolves.toMatchObject([{ category: null }]);
    });
  });
});
