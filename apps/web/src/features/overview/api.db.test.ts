import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { resetTestDb, sql } from "#/test/db.ts";
import { addCurrentPeriod, addFamily } from "#/test/seed.ts";
import { todayUtc } from "#/features/periods/server";
import { listBills, payBill, saveBill, savePeriodBills } from "#/features/bills";

import { getMonthSummary } from "./api.ts";

vi.mock("cloudflare:workers", () => ({ env: {} }));
vi.mock("@tanstack/react-start", async () => import("#/test/server-fn.ts"));
vi.mock("@tanstack/react-start/server", () => ({ getRequestHeaders: () => new Headers() }));
vi.mock("#/db/index.ts", async () => ({ db: (await import("#/test/db.ts")).testDb }));
vi.mock("#/features/auth/auth.ts", async () => import("#/test/session.ts"));

beforeEach(() => {
  resetTestDb();
});

describe("the month summary", () => {
  it("has no To pay without bills", async () => {
    const { familyId } = addFamily("a");
    addCurrentPeriod(familyId);

    expect(await getMonthSummary()).toMatchObject({ earned: 0, spent: 0, toPay: null });
  });

  it("counts only what bills still need in To pay", async () => {
    const { familyId, userId } = addFamily("a");
    const period = addCurrentPeriod(familyId);
    sql(
      "insert into income (id, family_id, amount, date, created_by_id) values ('pay', ?, 200000, ?, ?)",
      familyId,
      todayUtc(),
      userId,
    );
    await saveBill({ data: { name: "Rent", amount: 50_000, categoryId: null } });
    await saveBill({ data: { name: "Gym", amount: 3000, categoryId: null } });
    const rent = (await listBills()).find((bill) => bill.name === "Rent")!.id;

    expect(await getMonthSummary()).toMatchObject({ earned: 200_000, spent: 0, toPay: 53_000 });

    await payBill({ data: { billId: rent } });
    expect(await getMonthSummary()).toMatchObject({ spent: 50_000, toPay: 3000 });

    // Rent goes up after it was paid: only the difference is still to pay.
    await savePeriodBills({
      data: { periodId: period.id, bills: [{ billId: rent, amount: 70_000 }] },
    });
    expect(await getMonthSummary()).toMatchObject({ spent: 50_000, toPay: 23_000 });
  });
});
