import { fc, test } from "@fast-check/vitest";
import { describe, expect, it } from "vite-plus/test";

import { date, budget } from "#/testing/arbitraries.ts";
import { shiftDays } from "#/testing/dates.ts";

import {
  formatBudgetDates,
  budgetDisplayName,
  budgetsOverlap,
  suggestNextBudget,
} from "./dates.ts";

describe(suggestNextBudget, () => {
  it("starts the day after the latest budget and runs one month", () => {
    expect(suggestNextBudget("2026-12-14", "2026-12-20")).toStrictEqual({
      start: "2026-12-15",
      end: "2027-01-14",
    });
  });

  it("starts today when there are no budgets", () => {
    expect(suggestNextBudget(null, "2026-12-20")).toStrictEqual({
      start: "2026-12-20",
      end: "2027-01-19",
    });
  });

  it("uses a shorter month's last day before stepping back", () => {
    expect(suggestNextBudget("2027-01-30", "2027-01-01")).toStrictEqual({
      start: "2027-01-31",
      end: "2027-02-27",
    });
  });

  it("handles leap years and month ends", () => {
    expect(suggestNextBudget("2028-01-30", "2028-01-01")).toStrictEqual({
      start: "2028-01-31",
      end: "2028-02-28",
    });
    expect(suggestNextBudget("2026-12-31", "2026-12-01")).toStrictEqual({
      start: "2027-01-01",
      end: "2027-01-31",
    });
  });
});

describe(budgetsOverlap, () => {
  const dec = { startDate: "2026-12-15", endDate: "2027-01-14" };

  it("does not count touching budgets as overlapping", () => {
    expect(
      budgetsOverlap(dec, { startDate: "2027-01-15", endDate: "2027-02-14" })
    ).toBeFalsy();
    expect(
      budgetsOverlap(dec, { startDate: "2026-11-15", endDate: "2026-12-14" })
    ).toBeFalsy();
  });

  it("counts a shared day as overlapping", () => {
    expect(
      budgetsOverlap(dec, { startDate: "2027-01-14", endDate: "2027-02-13" })
    ).toBeTruthy();
    expect(
      budgetsOverlap(dec, { startDate: "2026-12-01", endDate: "2026-12-15" })
    ).toBeTruthy();
  });

  it("counts containment as overlapping", () => {
    expect(
      budgetsOverlap(dec, { startDate: "2026-12-20", endDate: "2026-12-21" })
    ).toBeTruthy();
    expect(
      budgetsOverlap(dec, { startDate: "2026-01-01", endDate: "2027-12-31" })
    ).toBeTruthy();
  });
});

describe("formatBudgetDates and budgetDisplayName", () => {
  it("shows short dates within one year", () => {
    expect(formatBudgetDates("2026-07-01", "2026-07-14", 2026)).toBe(
      "Jul 1 – Jul 14"
    );
  });

  it.each([2025, 2027])("adds the year when it's %i now", (thisYear) => {
    expect(formatBudgetDates("2026-07-01", "2026-07-14", thisYear)).toBe(
      "Jul 1 – Jul 14, 2026"
    );
  });

  it("adds years when crossing a year", () => {
    expect(formatBudgetDates("2026-12-15", "2027-01-14", 2027)).toBe(
      "Dec 15, 2026 – Jan 14, 2027"
    );
  });

  it("prefers the name, falling back to the dates", () => {
    const dates = { startDate: "2020-07-01", endDate: "2020-07-14" };
    const shown = "Jul 1 – Jul 14, 2020";

    expect(budgetDisplayName({ ...dates, name: "Holiday" })).toBe("Holiday");
    expect(budgetDisplayName({ ...dates, name: null })).toBe(shown);
    expect(budgetDisplayName({ ...dates, name: "  " })).toBe(shown);
  });
});

describe("any suggested budget", () => {
  test.prop([date(), date()])(
    "follows the latest one without a gap and lasts a month",
    (latestEnd, today) => {
      const { start, end } = suggestNextBudget(latestEnd, today);

      expect(start).toBe(shiftDays(latestEnd, 1));
      expect(
        end >= shiftDays(start, 27) && end <= shiftDays(start, 30)
      ).toBeTruthy();
    }
  );
});

describe("any two budgets", () => {
  test.prop([
    budget(),
    fc.integer({ min: -500, max: 500 }),
    fc.integer({ min: 0, max: 400 }),
  ])(
    "overlap exactly when some day is in both, whichever comes first",
    (a, offset, length) => {
      const startDate = shiftDays(a.startDate, offset);
      const b = { startDate, endDate: shiftDays(startDate, length) };

      const sharesDay = Array.from({ length: length + 1 }, (_, index) =>
        shiftDays(startDate, index)
      ).some((day) => day >= a.startDate && day <= a.endDate);

      expect(budgetsOverlap(a, b)).toBe(sharesDay);
      expect(budgetsOverlap(b, a)).toBe(sharesDay);
    }
  );
});
