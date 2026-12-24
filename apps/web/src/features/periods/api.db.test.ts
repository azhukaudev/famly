import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { shiftDays } from "#/test/dates.ts";
import { beforeStatement, resetTestDb, sql } from "#/test/db.ts";
import { addCurrentPeriod, addFamily, addPeriod } from "#/test/seed.ts";
import {
  getPeriodBills,
  listBills,
  payBill,
  saveBill,
  savePeriodBills,
  toPayTotal,
} from "#/features/bills";

import { listPeriods, savePeriod } from "./api.ts";

vi.mock("cloudflare:workers", () => ({ env: {} }));
vi.mock("@tanstack/react-start", async () => import("#/test/server-fn.ts"));
vi.mock("@tanstack/react-start/server", () => ({ getRequestHeaders: () => new Headers() }));
vi.mock("#/db/index.ts", async () => ({ db: (await import("#/test/db.ts")).testDb }));
vi.mock("#/features/auth/auth.ts", async () => import("#/test/session.ts"));

beforeEach(() => {
  resetTestDb();
});

async function toPayById() {
  return Object.fromEntries((await listPeriods()).map((row) => [row.id, row.toPay]));
}

describe("the periods list", () => {
  it("has no To pay without bills", async () => {
    const { familyId } = addFamily("a");
    addPeriod(familyId, "old", "2020-01-01", "2020-01-31");

    expect(await toPayById()).toEqual({ old: null });
  });

  it("shows what each period's own bills still need, as its page does", async () => {
    // Another family with its own bill and spend over the same dates.
    addCurrentPeriod(addFamily("b").familyId, "theirs");
    await saveBill({ data: { name: "Rent", amount: 11_111, categoryId: null } });
    await payBill({ data: { billId: (await listBills())[0].id } });

    const { familyId } = addFamily("a");
    addPeriod(familyId, "old", "2020-01-01", "2020-01-31");
    const now = addCurrentPeriod(familyId, "now");
    addPeriod(familyId, "next", shiftDays(now.endDate, 1), shiftDays(now.endDate, 30));
    await saveBill({ data: { name: "Gym", amount: 3000, categoryId: null } });
    await saveBill({ data: { name: "Rent", amount: 50_000, categoryId: null } });
    const rent = (await listBills()).find((bill) => bill.name === "Rent")!.id;
    await payBill({ data: { billId: rent } });
    await savePeriodBills({
      data: { periodId: "now", bills: [{ billId: rent, amount: 70_000 }] },
    });

    // now: 20,000 of the rent and the gym. next: both in full, at the usual amounts.
    expect(await toPayById()).toEqual({ old: null, now: 23_000, next: 53_000 });
    expect(toPayTotal((await getPeriodBills({ data: { id: "now" } }))!)).toBe(23_000);
    expect(toPayTotal((await getPeriodBills({ data: { id: "next" } }))!)).toBe(53_000);
  });
});

const names = () => sql("select name from period order by start_date").map(({ name }) => name);

describe("saving a period while someone else does", () => {
  const january = { startDate: "2020-01-01", endDate: "2020-01-31" };

  it("refuses a new period with the same days", async () => {
    const { familyId } = addFamily("a");
    beforeStatement(/^insert into "period"/, () =>
      addPeriod(familyId, "theirs", "2020-01-31", "2020-02-28"),
    );

    await expect(savePeriod({ data: { name: "mine", ...january } })).rejects.toThrow(
      "These dates overlap theirs.",
    );
    expect(names()).toEqual(["theirs"]);
  });

  it("refuses to move a period onto the same days", async () => {
    const { familyId } = addFamily("a");
    addPeriod(familyId, "mine", "2019-12-01", "2019-12-31");
    beforeStatement(/^update "period"/, () =>
      addPeriod(familyId, "theirs", "2020-01-31", "2020-02-28"),
    );

    await expect(savePeriod({ data: { id: "mine", name: "mine", ...january } })).rejects.toThrow(
      "These dates overlap theirs.",
    );
    expect(sql("select start_date from period where id = 'mine'")).toEqual([
      { start_date: "2019-12-01" },
    ]);
  });

  it("asks to try again when the other period is gone already", async () => {
    const { familyId } = addFamily("a");
    beforeStatement(/^insert into "period"/, () => {
      addPeriod(familyId, "theirs", january.startDate, january.endDate);
      beforeStatement(/^select .* from "period"/, () => sql("delete from period"));
    });

    await expect(savePeriod({ data: { name: "mine", ...january } })).rejects.toThrow(
      "Your periods just changed. Try again.",
    );
    expect(names()).toEqual([]);
  });

  it("says so when the period is gone", async () => {
    addFamily("a");

    await expect(savePeriod({ data: { id: "gone", name: null, ...january } })).rejects.toThrow(
      "This period no longer exists.",
    );
  });

  it("allows the same days in another family, and the day right after", async () => {
    addPeriod(addFamily("b").familyId, "other family", january.startDate, january.endDate);
    addPeriod(addFamily("a").familyId, "before", "2019-12-01", "2019-12-31");

    await savePeriod({ data: { name: "mine", ...january } });

    expect(names()).toEqual(["before", "other family", "mine"]);
  });
});
