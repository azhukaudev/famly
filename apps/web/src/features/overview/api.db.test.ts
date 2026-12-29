import { beforeEach, describe, expect, it } from "vite-plus/test";

import { payBill, saveBill, savePeriodBills } from "#/features/bills";
import { todayUtc } from "#/features/periods/server";
import { resetTestDb, sql } from "#/testing/db.ts";
import { addCurrentPeriod, addHousehold, billId } from "#/testing/seed.ts";

import { getMonthSummary } from "./api.ts";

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
    const { householdId, userId } = await addHousehold("a");
    const period = await addCurrentPeriod(householdId);
    await sql(
      "insert into income (id, household_id, amount, date, created_by_id) values ('pay', ?, 200000, ?, ?)",
      householdId,
      todayUtc(),
      userId
    );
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
