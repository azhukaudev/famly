import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { beforeStatement, resetTestDb, sql } from "#/test/db.ts";
import { addCategory, addCurrentPeriod, addFamily } from "#/test/seed.ts";
import { todayUtc } from "#/features/periods/server";
import { listBills, saveBill } from "#/features/bills";

import { saveSpend } from "./api.ts";

vi.mock("@tanstack/react-start", async () => import("#/test/server-fn.ts"));
vi.mock("@tanstack/react-start/server", () => ({ getRequestHeaders: () => new Headers() }));
vi.mock("#/db/index.ts", async () => ({ db: (await import("#/test/db.ts")).testDb }));
vi.mock("#/features/auth/auth.ts", async () => import("#/test/session.ts"));

async function addRent(name = "Rent") {
  await saveBill({ data: { name, amount: 50_000, categoryId: null } });
  const rent = (await listBills()).find((bill) => bill.name === name);
  if (!rent) {
    throw new Error("bill was not saved");
  }
  return rent.id;
}

function spend(fields: { id?: string; billId?: string | null; categoryId?: string | null }) {
  return { amount: 1000, categoryId: null, date: todayUtc(), note: null, ...fields };
}

function paidDeletedBill() {
  return sql("select paid_deleted_bill as paid from spend");
}

function links() {
  return sql("select bill_id as billId from spend");
}

beforeEach(async () => {
  await resetTestDb();
});

describe("linking a spend to a bill", () => {
  it("links, keeps the link on an edit that leaves it out, and unlinks with null", async () => {
    const { familyId } = await addFamily("a");
    await addCurrentPeriod(familyId);
    const rent = await addRent();

    await saveSpend({ data: spend({ billId: rent }) });
    expect(await links()).toEqual([{ billId: rent }]);
    const [row] = await sql("select id from spend");
    const id = String(row?.id);

    // An older tab doesn't know about bills and sends no billId.
    await saveSpend({ data: spend({ id }) });
    expect(await links()).toEqual([{ billId: rent }]);

    await saveSpend({ data: spend({ id, billId: null }) });
    expect(await links()).toEqual([{ billId: null }]);
  });

  it("forgets the deleted bill it paid once it's linked to another one", async () => {
    const { familyId } = await addFamily("a");
    await addCurrentPeriod(familyId);
    const rent = await addRent();
    await saveSpend({ data: spend({ billId: rent }) });
    // What deleting the bill does.
    await sql("update spend set bill_id = null, paid_deleted_bill = 1");
    const [row] = await sql("select id from spend");
    const id = String(row?.id);

    // An edit of something else sends no bill, as the deleted one can't be picked.
    await saveSpend({ data: spend({ id, billId: null }) });
    expect(await paidDeletedBill()).toEqual([{ paid: 1 }]);

    await saveSpend({ data: spend({ id, billId: await addRent("New rent") }) });
    await saveSpend({ data: spend({ id, billId: null }) });
    expect(await links()).toEqual([{ billId: null }]);
    expect(await paidDeletedBill()).toEqual([{ paid: 0 }]);
  });

  it("refuses another family's bill", async () => {
    await addFamily("a");
    const rent = await addRent();

    await addFamily("b");
    await expect(saveSpend({ data: spend({ billId: rent }) })).rejects.toThrow(
      "This bill no longer exists.",
    );
    expect(await links()).toEqual([]);
  });
});

describe("saving a spend while its bill or category is deleted", () => {
  it("asks to try again when the bill goes", async () => {
    const { familyId } = await addFamily("a");
    await addCurrentPeriod(familyId);
    const rent = await addRent();

    beforeStatement(/^insert into "spend"/, () => sql("delete from bill where id = ?", rent));

    await expect(saveSpend({ data: spend({ billId: rent }) })).rejects.toThrow(
      "This bill or category just changed. Try again.",
    );
    expect(await links()).toEqual([]);
  });

  it("asks to try again when the category goes during an edit", async () => {
    const { familyId } = await addFamily("a");
    const food = await addCategory(familyId, "food");
    await saveSpend({ data: spend({}) });
    const [row] = await sql("select id from spend");
    const id = String(row?.id);

    beforeStatement(/^update "spend"/, () => sql("delete from category where id = ?", food));

    await expect(saveSpend({ data: spend({ id, categoryId: food }) })).rejects.toThrow(
      "This bill or category just changed. Try again.",
    );
    expect(await sql("select category_id as categoryId from spend")).toEqual([
      { categoryId: null },
    ]);
  });
});
