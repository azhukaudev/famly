import { beforeEach, describe, expect, it } from "vite-plus/test";

import { payBill, saveBill, savePeriodBills } from "#/features/bills";
import { todayUtc } from "#/features/periods/server";
import { saveTransaction } from "#/features/transactions";
import { resetTestDb } from "#/testing/db.ts";
import { addCurrentPeriod, addHousehold, billId } from "#/testing/seed.ts";

import { getMonthSummary, getSpendHeatmap } from "./api.ts";

describe("the month summary", () => {
  beforeEach(async () => {
    await resetTestDb();
  });

  it("has no To pay without bills", async () => {
    const { householdId } = await addHousehold("a");
    await addCurrentPeriod(householdId);

    await expect(getMonthSummary()).resolves.toMatchObject({
      earned: 0,
      spent: 0,
      toPay: null,
    });
  });

  it("counts only what bills still need in To pay", async () => {
    const { householdId } = await addHousehold("a");
    const period = await addCurrentPeriod(householdId);
    await saveTransaction({
      data: {
        kind: "income",
        amount: 200_000,
        date: todayUtc(),
        note: null,
      },
    });
    await saveBill({
      data: { name: "Rent", amount: 50_000, categoryId: null },
    });
    await saveBill({ data: { name: "Gym", amount: 3000, categoryId: null } });
    const rent = await billId("Rent");

    await expect(getMonthSummary()).resolves.toMatchObject({
      earned: 200_000,
      spent: 0,
      toPay: 53_000,
    });

    await payBill({ data: { billId: rent } });

    await expect(getMonthSummary()).resolves.toMatchObject({
      spent: 50_000,
      toPay: 3000,
    });

    await savePeriodBills({
      data: { periodId: period.id, bills: [{ billId: rent, amount: 70_000 }] },
    });

    await expect(getMonthSummary()).resolves.toMatchObject({
      spent: 50_000,
      toPay: 23_000,
    });
  });
});

describe("the heatmap", () => {
  beforeEach(async () => {
    await resetTestDb();
  });

  it("adds up a day's spends, without its incomes", async () => {
    await addHousehold("a");
    const day = { date: todayUtc(), note: null };
    const links = { categoryId: null, billId: null };
    await saveTransaction({
      data: { ...day, ...links, kind: "spend", amount: 100 },
    });
    await saveTransaction({
      data: { ...day, ...links, kind: "spend", amount: 20 },
    });
    await saveTransaction({ data: { ...day, kind: "income", amount: 5000 } });

    await expect(getSpendHeatmap()).resolves.toStrictEqual({
      today: todayUtc(),
      days: [{ date: todayUtc(), total: 120 }],
    });
  });
});
