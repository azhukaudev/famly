import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { shiftDays } from "#/test/dates.ts";
import { beforeStatement, resetTestDb, sql } from "#/test/db.ts";
import { addCategory, addCurrentPeriod, addFamily, addPeriod } from "#/test/seed.ts";
import { todayUtc } from "#/features/periods/server";
import { deletePeriod, savePeriod } from "#/features/periods";
import { saveSpend } from "#/features/spends";

import {
  deleteBill,
  getCurrentBills,
  getPeriodBills,
  listBills,
  payBill,
  saveBill,
  savePeriodBills,
} from "./api.ts";

vi.mock("cloudflare:workers", () => ({ env: {} }));
vi.mock("@tanstack/react-start", async () => import("#/test/server-fn.ts"));
vi.mock("@tanstack/react-start/server", () => ({ getRequestHeaders: () => new Headers() }));
vi.mock("#/db/index.ts", async () => ({ db: (await import("#/test/db.ts")).testDb }));
vi.mock("#/features/auth/auth.ts", async () => import("#/test/session.ts"));

/** Adds a bill and returns its id. */
async function addBill(name: string, amount: number, categoryId: string | null = null) {
  await saveBill({ data: { name, amount, categoryId } });
  const bill = (await listBills()).find((row) => row.name === name);
  if (!bill) {
    throw new Error(`bill ${name} was not saved`);
  }
  return bill.id;
}

async function currentBill(id: string) {
  return (await getCurrentBills())?.find((row) => row.id === id);
}

function spends() {
  return sql(
    "select amount, bill_id as billId, category_id as categoryId, note, date from spend order by amount desc",
  );
}

beforeEach(() => {
  resetTestDb();
});

describe("Paid", () => {
  it("logs one spend for the bill, even when clicked six times at once", async () => {
    const { familyId } = addFamily("a");
    addCurrentPeriod(familyId);
    const housing = addCategory(familyId, "housing");
    const rent = await addBill("Rent", 50_000, housing);

    await Promise.all(Array.from({ length: 6 }, async () => payBill({ data: { billId: rent } })));

    expect(spends()).toEqual([
      { amount: 50_000, billId: rent, categoryId: housing, note: "Rent", date: todayUtc() },
    ]);
    expect(await currentBill(rent)).toMatchObject({ paidAmount: 50_000, left: 0 });
  });

  it("logs only what a part-paid bill still needs", async () => {
    const { familyId } = addFamily("a");
    const period = addCurrentPeriod(familyId);
    const rent = await addBill("Rent", 50_000);
    await payBill({ data: { billId: rent } });

    await savePeriodBills({
      data: { periodId: period.id, bills: [{ billId: rent, amount: 70_000 }] },
    });
    expect(await currentBill(rent)).toMatchObject({
      amount: 70_000,
      paidAmount: 50_000,
      left: 20_000,
    });

    await payBill({ data: { billId: rent } });
    await payBill({ data: { billId: rent } });
    expect(spends().map((row) => row.amount)).toEqual([50_000, 20_000]);
  });

  it("asks to try again when the bill is deleted mid-click", async () => {
    const { familyId } = addFamily("a");
    addCurrentPeriod(familyId);
    const rent = await addBill("Rent", 50_000);

    beforeStatement(/^insert into "spend"/, () => sql("delete from bill where id = ?", rent));

    await expect(payBill({ data: { billId: rent } })).rejects.toThrow(
      "This bill just changed. Try again.",
    );
    expect(spends()).toEqual([]);
  });

  it("asks to try again when the bill's category is deleted mid-click", async () => {
    const { familyId } = addFamily("a");
    addCurrentPeriod(familyId);
    const housing = addCategory(familyId, "housing");
    const rent = await addBill("Rent", 50_000, housing);

    beforeStatement(/^insert into "spend"/, () =>
      sql("delete from category where id = ?", housing),
    );

    await expect(payBill({ data: { billId: rent } })).rejects.toThrow(
      "This bill just changed. Try again.",
    );
    expect(spends()).toEqual([]);
  });

  it("doesn't blame the bill when saving fails for another reason", async () => {
    const { familyId } = addFamily("a");
    addCurrentPeriod(familyId);
    const rent = await addBill("Rent", 50_000);

    beforeStatement(/^insert into "spend"/, () => {
      throw new Error("disk full");
    });

    await expect(payBill({ data: { billId: rent } })).rejects.not.toThrow(
      "This bill just changed. Try again.",
    );
    expect(spends()).toEqual([]);
  });

  it("needs a period for today", async () => {
    const { familyId } = addFamily("a");
    addPeriod(familyId, "old", "2020-01-01", "2020-01-31");
    const rent = await addBill("Rent", 50_000);

    await expect(payBill({ data: { billId: rent } })).rejects.toThrow(
      "There's no period for today.",
    );
  });
});

describe("editing a bill", () => {
  it("changes its name, usual amount and category", async () => {
    const { familyId } = addFamily("a");
    const housing = addCategory(familyId, "housing");
    const rent = await addBill("Rent", 50_000);
    const gym = await addBill("Gym", 3000);

    await saveBill({ data: { id: rent, name: "Flat", amount: 55_000, categoryId: housing } });

    expect(await listBills()).toMatchObject([
      { id: rent, name: "Flat", amount: 55_000, categoryId: housing },
      { id: gym, name: "Gym", amount: 3000, categoryId: null },
    ]);
  });
});

describe("a bill's periods", () => {
  it("leaves out periods that ended before the bill was added", async () => {
    const { familyId } = addFamily("a");
    const old = addPeriod(familyId, "old", "2020-01-01", "2020-01-31");
    addCurrentPeriod(familyId);
    const rent = await addBill("Rent", 50_000);

    expect(await getPeriodBills({ data: { id: old.id } })).toEqual([]);
    expect(await currentBill(rent)).toMatchObject({ amount: 50_000, left: 50_000 });
  });

  it("counts a spend in the period its date is in, so moving it moves the payment", async () => {
    const { familyId } = addFamily("a");
    const now = addCurrentPeriod(familyId);
    const next = addPeriod(familyId, "next", shiftDays(now.endDate, 1), shiftDays(now.endDate, 30));
    const rent = await addBill("Rent", 50_000);
    await payBill({ data: { billId: rent } });
    const [paid] = sql("select id from spend");

    await saveSpend({
      data: {
        id: String(paid?.id),
        amount: 50_000,
        categoryId: null,
        date: next.startDate,
        note: "Rent",
      },
    });

    expect(await currentBill(rent)).toMatchObject({ paidAmount: null, left: 50_000 });
    expect(await getPeriodBills({ data: { id: next.id } })).toMatchObject([
      { id: rent, paidAmount: 50_000, left: 0 },
    ]);
  });

  it("saves many period amounts at once within D1's limits", async () => {
    const { familyId } = addFamily("a");
    const period = addCurrentPeriod(familyId);
    const ids = await Promise.all(
      Array.from({ length: 120 }, async (_, index) => addBill(`Bill ${index}`, 1000)),
    );

    await savePeriodBills({
      data: {
        periodId: period.id,
        bills: ids.map((billId, index) => ({ billId, amount: 2000 + index })),
      },
    });
    expect(sql("select count(*) as rows from period_bill")).toEqual([{ rows: 120 }]);

    await savePeriodBills({
      data: {
        periodId: period.id,
        bills: ids.map((billId, index) => ({ billId, amount: index % 2 === 0 ? 5000 : null })),
      },
    });
    expect(
      sql("select count(*) as rows, min(amount) as low, max(amount) as high from period_bill"),
    ).toEqual([{ rows: 60, low: 5000, high: 5000 }]);
  });
});

describe("re-creating", () => {
  it("a period keeps its bills paid, so Paid doesn't log them twice", async () => {
    const { familyId } = addFamily("a");
    const period = addCurrentPeriod(familyId);
    const rent = await addBill("Rent", 50_000);
    await payBill({ data: { billId: rent } });

    await deletePeriod({ data: { id: period.id } });
    await savePeriod({
      data: { name: null, startDate: period.startDate, endDate: period.endDate },
    });

    expect(await currentBill(rent)).toMatchObject({ paidAmount: 50_000, left: 0 });
    await payBill({ data: { billId: rent } });
    expect(spends()).toHaveLength(1);
  });

  it("a bill starts it unpaid, and linking the old spend pays it again", async () => {
    const { familyId } = addFamily("a");
    addCurrentPeriod(familyId);
    const oldRent = await addBill("Rent", 50_000);
    await payBill({ data: { billId: oldRent } });
    await deleteBill({ data: { id: oldRent } });

    const rent = await addBill("Rent", 50_000);
    expect(await currentBill(rent)).toMatchObject({ paidAmount: null, left: 50_000 });

    const [paid] = sql("select id from spend");
    await saveSpend({
      data: {
        id: String(paid?.id),
        amount: 50_000,
        categoryId: null,
        date: todayUtc(),
        note: "Rent",
        billId: rent,
      },
    });
    expect(await currentBill(rent)).toMatchObject({ paidAmount: 50_000, left: 0 });
  });
});

describe("deleting a bill", () => {
  it("keeps its spends but unlinks them, and drops its period amounts", async () => {
    const { familyId } = addFamily("a");
    const period = addCurrentPeriod(familyId);
    const rent = await addBill("Rent", 50_000);
    await payBill({ data: { billId: rent } });
    await payBill({ data: { billId: await addBill("Water", 700) } });
    sql(
      "insert into spend (id, family_id, amount, date) values ('loose', ?, 600, ?)",
      familyId,
      period.startDate,
    );
    await savePeriodBills({
      data: { periodId: period.id, bills: [{ billId: rent, amount: 60_000 }] },
    });

    await deleteBill({ data: { id: rent } });

    expect(spends()[0]).toMatchObject({ amount: 50_000, billId: null });
    expect(sql("select count(*) as rows from period_bill")).toEqual([{ rows: 0 }]);
    // Only its own spends are marked.
    expect(
      sql("select amount, paid_deleted_bill as marked from spend order by amount desc"),
    ).toEqual([
      { amount: 50_000, marked: 1 },
      { amount: 700, marked: 0 },
      { amount: 600, marked: 0 },
    ]);
  });
});

describe("bill names", () => {
  it("are unique within a family, not across families", async () => {
    addFamily("a");
    await addBill("Rent", 50_000);
    await expect(addBill("Rent", 1000)).rejects.toThrow('A bill named "Rent" already exists.');

    addFamily("b");
    await expect(addBill("Rent", 1000)).resolves.toBeTypeOf("string");
  });
});

describe("another family", () => {
  it("can't see, change, pay or delete a family's bills", async () => {
    const a = addFamily("a");
    const aPeriod = addCurrentPeriod(a.familyId);
    const aCategory = addCategory(a.familyId, "a-housing");
    const rent = await addBill("Rent", 50_000);

    const b = addFamily("b");
    const bPeriod = addCurrentPeriod(b.familyId);

    expect(await listBills()).toEqual([]);
    expect(await getPeriodBills({ data: { id: aPeriod.id } })).toBeNull();
    await expect(
      saveBill({ data: { id: rent, name: "Mine", amount: 1, categoryId: null } }),
    ).rejects.toThrow("This bill no longer exists.");
    await expect(
      saveBill({ data: { name: "Gym", amount: 1, categoryId: aCategory } }),
    ).rejects.toThrow("This category no longer exists.");
    await expect(payBill({ data: { billId: rent } })).rejects.toThrow(
      "This bill no longer exists.",
    );
    await expect(
      savePeriodBills({ data: { periodId: aPeriod.id, bills: [{ billId: rent, amount: 1 }] } }),
    ).rejects.toThrow("This period no longer exists.");
    await savePeriodBills({ data: { periodId: bPeriod.id, bills: [{ billId: rent, amount: 1 }] } });
    await deleteBill({ data: { id: rent } });

    expect(sql("select name, amount from bill")).toEqual([{ name: "Rent", amount: 50_000 }]);
    expect(sql("select count(*) as rows from period_bill")).toEqual([{ rows: 0 }]);
    expect(spends()).toEqual([]);
  });
});
