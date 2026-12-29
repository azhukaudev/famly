import { beforeEach, describe, expect, it } from "vite-plus/test";

import {
  getPeriodBills,
  payBill,
  saveBill,
  savePeriodBills,
  toPayTotal,
} from "#/features/bills";
import { shiftDays } from "#/testing/dates.ts";
import { beforeStatement, resetTestDb, sql } from "#/testing/db.ts";
import {
  addCategory,
  addCurrentPeriod,
  addHousehold,
  addPeriod,
  billId,
} from "#/testing/seed.ts";

import { listPeriods, savePeriod } from "./api.ts";

const toPayById = async () => {
  const periods = await listPeriods();

  return Object.fromEntries(periods.map((row) => [row.id, row.toPay]));
};

const names = async () => {
  const periods = await sql("select name from period order by start_date");

  return periods.map(({ name }) => name);
};

describe("periods on the server", () => {
  beforeEach(async () => {
    await resetTestDb();
  });

  describe("the periods list", () => {
    it("adds up what was earned and spent on each period's own days", async () => {
      const { householdId } = await addHousehold("a");
      await addPeriod(householdId, "january", "2020-01-01", "2020-01-31");
      await addPeriod(householdId, "february", "2020-02-01", "2020-02-29");

      await Promise.all(
        ["spend", "income"].map(
          async (table) =>
            await sql(
              `insert into ${table} (id, household_id, amount, date) values
               ('first', ?, 100, '2020-01-01'), ('last', ?, 20, '2020-01-31'),
               ('next', ?, 3, '2020-02-01'), ('outside', ?, 9000, '2020-03-01')`,
              householdId,
              householdId,
              householdId,
              householdId
            )
        )
      );

      await expect(listPeriods()).resolves.toMatchObject([
        { id: "february", earned: 3, spent: 3 },
        { id: "january", earned: 120, spent: 120 },
      ]);
    });

    it("has no To pay without bills", async () => {
      const { householdId } = await addHousehold("a");
      await addPeriod(householdId, "old", "2020-01-01", "2020-01-31");

      await expect(toPayById()).resolves.toStrictEqual({ old: null });
    });

    it("shows what each period's own bills still need, as its page does", async () => {
      const theirs = await addHousehold("b");
      await addCurrentPeriod(theirs.householdId, "theirs");
      await saveBill({
        data: { name: "Rent", amount: 11_111, categoryId: null },
      });
      await payBill({ data: { billId: await billId("Rent") } });

      const { householdId } = await addHousehold("a");
      await addPeriod(householdId, "old", "2020-01-01", "2020-01-31");
      const now = await addCurrentPeriod(householdId, "now");
      await addPeriod(
        householdId,
        "next",
        shiftDays(now.endDate, 1),
        shiftDays(now.endDate, 30)
      );
      await saveBill({ data: { name: "Gym", amount: 3000, categoryId: null } });
      await saveBill({
        data: { name: "Rent", amount: 50_000, categoryId: null },
      });
      const rent = await billId("Rent");
      await payBill({ data: { billId: rent } });
      await savePeriodBills({
        data: { periodId: "now", bills: [{ billId: rent, amount: 70_000 }] },
      });

      await expect(toPayById()).resolves.toStrictEqual({
        old: null,
        now: 23_000,
        next: 53_000,
      });

      const ofNow = await getPeriodBills({ data: { id: "now" } });
      const ofNext = await getPeriodBills({ data: { id: "next" } });

      expect(toPayTotal(ofNow ?? [])).toBe(23_000);
      expect(toPayTotal(ofNext ?? [])).toBe(53_000);
    });
  });

  describe("saving a period while someone else does", () => {
    const january = { startDate: "2020-01-01", endDate: "2020-01-31" };

    it("refuses a new period with the same days", async () => {
      const { householdId } = await addHousehold("a");
      beforeStatement(/^insert into "period"/u, async () => {
        await addPeriod(householdId, "theirs", "2020-01-31", "2020-02-28");
      });

      await expect(
        savePeriod({ data: { name: "mine", ...january } })
      ).rejects.toThrow("These dates overlap theirs.");
      await expect(names()).resolves.toStrictEqual(["theirs"]);
    });

    it("refuses to move a period onto the same days", async () => {
      const { householdId } = await addHousehold("a");
      await addPeriod(householdId, "mine", "2019-12-01", "2019-12-31");
      beforeStatement(/^update "period"/u, async () => {
        await addPeriod(householdId, "theirs", "2020-01-31", "2020-02-28");
      });

      await expect(
        savePeriod({ data: { id: "mine", name: "mine", ...january } })
      ).rejects.toThrow("These dates overlap theirs.");
      await expect(
        sql("select start_date from period where id = 'mine'")
      ).resolves.toStrictEqual([{ start_date: "2019-12-01" }]);
    });

    it("asks to try again when the other period is gone already", async () => {
      const { householdId } = await addHousehold("a");
      beforeStatement(/^insert into "period"/u, async () => {
        await addPeriod(
          householdId,
          "theirs",
          january.startDate,
          january.endDate
        );
        beforeStatement(/^select .* from "period"/u, async () => {
          await sql("delete from period");
        });
      });

      await expect(
        savePeriod({ data: { name: "mine", ...january } })
      ).rejects.toThrow("Your periods just changed. Try again.");
      await expect(names()).resolves.toStrictEqual([]);
    });

    it("saves nothing when a limit it copies can't be saved", async () => {
      const { householdId } = await addHousehold("a");
      const food = await addCategory(householdId, "food");
      await addPeriod(householdId, "before", "2019-12-01", "2019-12-31");
      await sql(
        "insert into period_limit (period_id, category_id, amount) values ('before', ?, 3000)",
        food
      );
      beforeStatement(/^insert into "period_limit"/u, async () => {
        await sql("delete from category");
      });

      await expect(
        savePeriod({ data: { name: "mine", ...january } })
      ).rejects.toThrow(/FOREIGN KEY/u);
      await expect(names()).resolves.toStrictEqual(["before"]);
    });

    it("says so when the period is gone", async () => {
      await addHousehold("a");

      await expect(
        savePeriod({ data: { id: "gone", name: null, ...january } })
      ).rejects.toThrow("This period no longer exists.");
    });

    it("allows the same days in another household, and the day right after", async () => {
      const other = await addHousehold("b");
      await addPeriod(
        other.householdId,
        "other household",
        january.startDate,
        january.endDate
      );
      const { householdId } = await addHousehold("a");
      await addPeriod(householdId, "before", "2019-12-01", "2019-12-31");

      await savePeriod({ data: { name: "mine", ...january } });

      await expect(names()).resolves.toStrictEqual([
        "before",
        "other household",
        "mine",
      ]);
    });
  });
});
