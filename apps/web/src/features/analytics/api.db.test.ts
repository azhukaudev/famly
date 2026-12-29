import { beforeEach, describe, expect, it } from "vite-plus/test";

import { payBill, saveBill } from "#/features/bills";
import { todayUtc } from "#/features/periods/server";
import { saveSpend } from "#/features/spends";
import { shiftDays } from "#/testing/dates.ts";
import { resetTestDb, sql } from "#/testing/db.ts";
import {
  addCategory,
  addCurrentPeriod,
  addHousehold,
  addPeriod,
  billId,
} from "#/testing/seed.ts";

import { getAnalytics } from "./api.ts";

const addSpend = async (
  amount: number,
  date: string,
  categoryId: string | null = null
) => {
  await saveSpend({ data: { amount, date, categoryId, note: null } });
};

const addIncome = async (householdId: string, amount: number, date: string) => {
  await sql(
    "insert into income (id, household_id, amount, date) values (?, ?, ?, ?)",
    `income-${householdId}`,
    householdId,
    amount,
    date
  );
};

describe("analytics", () => {
  beforeEach(async () => {
    await resetTestDb();
  });

  it("is null without a current period", async () => {
    const { householdId } = await addHousehold("a");
    await addPeriod(householdId, "old", "2020-01-01", "2020-01-31");
    await addSpend(1000, todayUtc());

    await expect(getAnalytics()).resolves.toBeNull();
  });

  it("has a period without money as zeros", async () => {
    const { householdId } = await addHousehold("a");
    const { id } = await addCurrentPeriod(householdId);

    await expect(getAnalytics()).resolves.toMatchObject({
      period: { id },
      today: todayUtc(),
      earned: 0,
      toPay: 0,
      days: [],
      categories: [],
    });
  });

  it("doesn't take a paid bill for everyday spending, also after it's deleted", async () => {
    const { householdId } = await addHousehold("a");
    await addCurrentPeriod(householdId);
    await addSpend(1000, todayUtc());
    await addSpend(90_000, todayUtc());
    await sql("update spend set paid_deleted_bill = 1 where amount = 90000");

    await expect(getAnalytics()).resolves.toMatchObject({
      days: [{ date: todayUtc(), total: 91_000, everyday: 1000 }],
    });
  });

  it("sums days in date order, both edges of the period and future dates included", async () => {
    const { householdId } = await addHousehold("a");
    const { startDate, endDate } = await addCurrentPeriod(householdId);
    await addSpend(400, endDate);
    await addSpend(100, startDate);
    await addSpend(200, todayUtc());
    await addSpend(50, todayUtc());
    await addSpend(9999, shiftDays(startDate, -1));
    await addSpend(9999, shiftDays(endDate, 1));

    const analytics = await getAnalytics();

    expect(analytics?.days).toStrictEqual([
      { date: startDate, total: 100, everyday: 100 },
      { date: todayUtc(), total: 250, everyday: 250 },
      { date: endDate, total: 400, everyday: 400 },
    ]);
    expect(analytics?.categories).toMatchObject([{ spent: 750 }]);
  });

  it("keeps bill payments out of everyday spends, and unpaid bills in To pay", async () => {
    const { householdId } = await addHousehold("a");
    await addCurrentPeriod(householdId);
    await addIncome(householdId, 200_000, todayUtc());
    await saveBill({
      data: { name: "Rent", amount: 50_000, categoryId: null },
    });
    await saveBill({ data: { name: "Gym", amount: 3000, categoryId: null } });
    const rent = await billId("Rent");
    await payBill({ data: { billId: rent } });
    await addSpend(700, todayUtc());

    await expect(getAnalytics()).resolves.toMatchObject({
      earned: 200_000,
      toPay: 3000,
      days: [{ total: 50_700, everyday: 700 }],
    });
  });

  it("groups spends by category, biggest first, then by name", async () => {
    const { householdId } = await addHousehold("a");
    await addCurrentPeriod(householdId);
    const pets = await addCategory(householdId, "Pets");
    const food = await addCategory(householdId, "Food");
    const cafes = await addCategory(householdId, "Cafes");
    await addCategory(householdId, "Unused");
    await sql(
      "update category set color = '#22c55e', icon = 'utensils' where id = ?",
      food
    );
    await addSpend(300, todayUtc(), pets);
    await addSpend(300, todayUtc(), cafes);
    await addSpend(400, todayUtc(), food);
    await addSpend(500, todayUtc(), food);
    await addSpend(250, todayUtc());
    await addSpend(350, todayUtc());

    const analytics = await getAnalytics();

    expect(analytics?.categories).toStrictEqual([
      {
        id: food,
        name: "Food",
        color: "#22c55e",
        icon: "utensils",
        spent: 900,
      },
      { id: null, name: null, color: null, icon: null, spent: 600 },
      { id: cafes, name: "Cafes", color: null, icon: null, spent: 300 },
      { id: pets, name: "Pets", color: null, icon: null, spent: 300 },
    ]);
  });

  it("shows the period asked for, finished or still to come", async () => {
    const { householdId } = await addHousehold("a");
    const now = await addCurrentPeriod(householdId, "now");
    await addPeriod(householdId, "old", "2020-01-01", "2020-01-31");
    await addPeriod(
      householdId,
      "next",
      shiftDays(now.endDate, 1),
      shiftDays(now.endDate, 30)
    );
    await addSpend(100, "2020-01-31");
    await addSpend(200, todayUtc());

    await expect(getAnalytics({ data: { id: "old" } })).resolves.toMatchObject({
      period: { id: "old" },
      days: [{ date: "2020-01-31", total: 100 }],
      categories: [{ spent: 100 }],
    });
    await expect(getAnalytics({ data: { id: "next" } })).resolves.toMatchObject(
      {
        period: { id: "next" },
        days: [],
      }
    );
  });

  it("goes back to the current period when the one asked for isn't the household's", async () => {
    const theirs = await addHousehold("b");
    await addPeriod(theirs.householdId, "theirs", "2020-01-01", "2020-01-31");
    const { householdId } = await addHousehold("a");

    await expect(getAnalytics({ data: { id: "theirs" } })).resolves.toBeNull();

    await addCurrentPeriod(householdId, "now");

    await expect(
      getAnalytics({ data: { id: "theirs" } })
    ).resolves.toMatchObject({
      period: { id: "now" },
    });
  });

  it("never shows another household's money", async () => {
    const theirs = await addHousehold("b");
    await addCurrentPeriod(theirs.householdId);
    await addIncome(theirs.householdId, 100_000, todayUtc());
    await saveBill({
      data: { name: "Rent", amount: 11_111, categoryId: null },
    });
    await addSpend(
      5000,
      todayUtc(),
      await addCategory(theirs.householdId, "Theirs")
    );

    const { householdId } = await addHousehold("a");
    await addCurrentPeriod(householdId);
    await addSpend(700, todayUtc());

    await expect(getAnalytics()).resolves.toMatchObject({
      earned: 0,
      toPay: 0,
      days: [{ date: todayUtc(), total: 700, everyday: 700 }],
      categories: [{ id: null, spent: 700 }],
    });
  });
});
