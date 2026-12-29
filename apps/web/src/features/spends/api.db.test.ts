import { beforeEach, describe, expect, it } from "vite-plus/test";

import { saveBill } from "#/features/bills";
import { todayUtc } from "#/features/periods/server";
import { beforeStatement, resetTestDb, sql } from "#/testing/db.ts";
import {
  addCategory,
  addCurrentPeriod,
  addHousehold,
  billId,
} from "#/testing/seed.ts";

import { saveSpend } from "./api.ts";

const addRent = async (name = "Rent") => {
  await saveBill({ data: { name, amount: 50_000, categoryId: null } });

  return await billId(name);
};

const spend = (fields: {
  id?: string;
  billId?: string | null;
  categoryId?: string | null;
}) => ({
  amount: 1000,
  categoryId: null,
  date: todayUtc(),
  note: null,
  ...fields,
});

const paidDeletedBill = async () =>
  await sql("select paid_deleted_bill as paid from spend");

const links = async () => await sql("select bill_id as billId from spend");

describe("spends on the server", () => {
  beforeEach(async () => {
    await resetTestDb();
  });

  describe("linking a spend to a bill", () => {
    it("links, keeps the link on an edit that leaves it out, and unlinks with null", async () => {
      const { householdId } = await addHousehold("a");
      await addCurrentPeriod(householdId);
      const rent = await addRent();

      await saveSpend({ data: spend({ billId: rent }) });

      await expect(links()).resolves.toStrictEqual([{ billId: rent }]);

      const [row] = await sql("select id from spend");
      const id = String(row?.id);

      await saveSpend({ data: spend({ id }) });

      await expect(links()).resolves.toStrictEqual([{ billId: rent }]);

      await saveSpend({ data: spend({ id, billId: null }) });

      await expect(links()).resolves.toStrictEqual([{ billId: null }]);
    });

    it("forgets the deleted bill it paid once it's linked to another one", async () => {
      const { householdId } = await addHousehold("a");
      await addCurrentPeriod(householdId);
      const rent = await addRent();
      await saveSpend({ data: spend({ billId: rent }) });
      await sql("update spend set bill_id = null, paid_deleted_bill = 1");
      const [row] = await sql("select id from spend");
      const id = String(row?.id);

      await saveSpend({ data: spend({ id, billId: null }) });

      await expect(paidDeletedBill()).resolves.toStrictEqual([{ paid: 1 }]);

      await saveSpend({
        data: spend({ id, billId: await addRent("New rent") }),
      });
      await saveSpend({ data: spend({ id, billId: null }) });

      await expect(links()).resolves.toStrictEqual([{ billId: null }]);
      await expect(paidDeletedBill()).resolves.toStrictEqual([{ paid: 0 }]);
    });

    it("refuses another household's bill", async () => {
      await addHousehold("a");
      const rent = await addRent();

      await addHousehold("b");

      await expect(
        saveSpend({ data: spend({ billId: rent }) })
      ).rejects.toThrow("This bill no longer exists.");
      await expect(links()).resolves.toStrictEqual([]);
    });
  });

  describe("saving a spend while its bill or category is deleted", () => {
    it("asks to try again when the bill goes", async () => {
      const { householdId } = await addHousehold("a");
      await addCurrentPeriod(householdId);
      const rent = await addRent();

      beforeStatement(/^insert into "spend"/u, async () => {
        await sql("delete from bill where id = ?", rent);
      });

      await expect(
        saveSpend({ data: spend({ billId: rent }) })
      ).rejects.toThrow("This bill or category just changed. Try again.");
      await expect(links()).resolves.toStrictEqual([]);
    });

    it("asks to try again when the category goes during an edit", async () => {
      const { householdId } = await addHousehold("a");
      const food = await addCategory(householdId, "food");
      await saveSpend({ data: spend({}) });
      const [row] = await sql("select id from spend");
      const id = String(row?.id);

      beforeStatement(/^update "spend"/u, async () => {
        await sql("delete from category where id = ?", food);
      });

      await expect(
        saveSpend({ data: spend({ id, categoryId: food }) })
      ).rejects.toThrow("This bill or category just changed. Try again.");
      await expect(
        sql("select category_id as categoryId from spend")
      ).resolves.toStrictEqual([{ categoryId: null }]);
    });
  });
});
