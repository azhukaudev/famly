import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { shiftDays } from "#/test/dates.ts";
import { resetTestDb, sql } from "#/test/db.ts";
import { addCategory, addCurrentPeriod, addFamily, addPeriod } from "#/test/seed.ts";
import { todayUtc } from "#/features/periods/server";
import { listBills, payBill, saveBill } from "#/features/bills";
import { saveSpend } from "#/features/spends";

import { getAnalytics } from "./api.ts";

vi.mock("@tanstack/react-start", async () => import("#/test/server-fn.ts"));
vi.mock("@tanstack/react-start/server", () => ({ getRequestHeaders: () => new Headers() }));
vi.mock("#/db/index.ts", async () => ({ db: (await import("#/test/db.ts")).testDb }));
vi.mock("#/features/auth/auth.ts", async () => import("#/test/session.ts"));

beforeEach(async () => {
  await resetTestDb();
});

const addSpend = (amount: number, date: string, categoryId: string | null = null) =>
  saveSpend({ data: { amount, date, categoryId, note: null } });

async function addIncome(familyId: string, amount: number, date: string) {
  await sql(
    "insert into income (id, family_id, amount, date) values (?, ?, ?, ?)",
    `income-${familyId}`,
    familyId,
    amount,
    date,
  );
}

describe("analytics", () => {
  it("is null without a current period", async () => {
    const { familyId } = await addFamily("a");
    await addPeriod(familyId, "old", "2020-01-01", "2020-01-31");
    await addSpend(1000, todayUtc());

    expect(await getAnalytics()).toBeNull();
  });

  it("has a period without money as zeros", async () => {
    const { familyId } = await addFamily("a");
    const { id } = await addCurrentPeriod(familyId);

    expect(await getAnalytics()).toMatchObject({
      period: { id },
      today: todayUtc(),
      earned: 0,
      toPay: 0,
      days: [],
      categories: [],
    });
  });

  it("doesn't take a paid bill for everyday spending, also after it's deleted", async () => {
    const { familyId } = await addFamily("a");
    await addCurrentPeriod(familyId);
    await addSpend(1000, todayUtc());
    await addSpend(90_000, todayUtc());
    await sql("update spend set paid_deleted_bill = 1 where amount = 90000");

    expect((await getAnalytics())?.days).toEqual([
      { date: todayUtc(), total: 91_000, everyday: 1000 },
    ]);
  });

  it("sums days in date order, both edges of the period and future dates included", async () => {
    const { familyId } = await addFamily("a");
    const { startDate, endDate } = await addCurrentPeriod(familyId);
    await addSpend(400, endDate);
    await addSpend(100, startDate);
    await addSpend(200, todayUtc());
    await addSpend(50, todayUtc());
    await addSpend(9999, shiftDays(startDate, -1));
    await addSpend(9999, shiftDays(endDate, 1));

    const analytics = await getAnalytics();
    expect(analytics?.days).toEqual([
      { date: startDate, total: 100, everyday: 100 },
      { date: todayUtc(), total: 250, everyday: 250 },
      { date: endDate, total: 400, everyday: 400 },
    ]);
    expect(analytics?.categories).toMatchObject([{ spent: 750 }]);
  });

  it("keeps bill payments out of everyday spends, and unpaid bills in To pay", async () => {
    const { familyId } = await addFamily("a");
    await addCurrentPeriod(familyId);
    await addIncome(familyId, 200_000, todayUtc());
    await saveBill({ data: { name: "Rent", amount: 50_000, categoryId: null } });
    await saveBill({ data: { name: "Gym", amount: 3000, categoryId: null } });
    const rent = (await listBills()).find((bill) => bill.name === "Rent")!.id;
    await payBill({ data: { billId: rent } });
    await addSpend(700, todayUtc());

    expect(await getAnalytics()).toMatchObject({
      earned: 200_000,
      toPay: 3000,
      days: [{ total: 50_700, everyday: 700 }],
    });
  });

  it("groups spends by category, biggest first, then by name", async () => {
    const { familyId } = await addFamily("a");
    await addCurrentPeriod(familyId);
    const pets = await addCategory(familyId, "Pets");
    const food = await addCategory(familyId, "Food");
    const cafes = await addCategory(familyId, "Cafes");
    await addCategory(familyId, "Unused");
    await sql("update category set color = '#22c55e', icon = 'utensils' where id = ?", food);
    await addSpend(300, todayUtc(), pets);
    await addSpend(300, todayUtc(), cafes);
    await addSpend(400, todayUtc(), food);
    await addSpend(500, todayUtc(), food);
    await addSpend(250, todayUtc());
    await addSpend(350, todayUtc());

    expect((await getAnalytics())?.categories).toEqual([
      { id: food, name: "Food", color: "#22c55e", icon: "utensils", spent: 900 },
      { id: null, name: null, color: null, icon: null, spent: 600 },
      { id: cafes, name: "Cafes", color: null, icon: null, spent: 300 },
      { id: pets, name: "Pets", color: null, icon: null, spent: 300 },
    ]);
  });

  it("shows the period asked for, finished or still to come", async () => {
    const { familyId } = await addFamily("a");
    const now = await addCurrentPeriod(familyId, "now");
    await addPeriod(familyId, "old", "2020-01-01", "2020-01-31");
    await addPeriod(familyId, "next", shiftDays(now.endDate, 1), shiftDays(now.endDate, 30));
    await addSpend(100, "2020-01-31");
    await addSpend(200, todayUtc());

    expect(await getAnalytics({ data: { id: "old" } })).toMatchObject({
      period: { id: "old" },
      days: [{ date: "2020-01-31", total: 100 }],
      categories: [{ spent: 100 }],
    });
    expect(await getAnalytics({ data: { id: "next" } })).toMatchObject({
      period: { id: "next" },
      days: [],
    });
  });

  it("goes back to the current period when the one asked for isn't the family's", async () => {
    await addPeriod((await addFamily("b")).familyId, "theirs", "2020-01-01", "2020-01-31");
    const { familyId } = await addFamily("a");

    expect(await getAnalytics({ data: { id: "theirs" } })).toBeNull();
    await addCurrentPeriod(familyId, "now");
    expect(await getAnalytics({ data: { id: "theirs" } })).toMatchObject({ period: { id: "now" } });
  });

  it("never shows another family's money", async () => {
    const theirs = await addFamily("b");
    await addCurrentPeriod(theirs.familyId);
    await addIncome(theirs.familyId, 100_000, todayUtc());
    await saveBill({ data: { name: "Rent", amount: 11_111, categoryId: null } });
    await addSpend(5000, todayUtc(), await addCategory(theirs.familyId, "Theirs"));

    const { familyId } = await addFamily("a");
    await addCurrentPeriod(familyId);
    await addSpend(700, todayUtc());

    expect(await getAnalytics()).toMatchObject({
      earned: 0,
      toPay: 0,
      days: [{ date: todayUtc(), total: 700, everyday: 700 }],
      categories: [{ id: null, spent: 700 }],
    });
  });
});
