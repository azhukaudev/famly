import { fc, test } from "@fast-check/vitest";
import { describe, expect, it } from "vite-plus/test";

import { date, period } from "#/testing/arbitraries.ts";
import { shiftDays } from "#/testing/dates.ts";

import {
  formatPeriodDates,
  periodDisplayName,
  periodsOverlap,
  suggestNextPeriod,
} from "./dates.ts";

describe(suggestNextPeriod, () => {
  it("starts the day after the latest period and runs one month", () => {
    expect(suggestNextPeriod("2026-12-14", "2026-12-20")).toStrictEqual({
      start: "2026-12-15",
      end: "2027-01-14",
    });
  });

  it("starts today when there are no periods", () => {
    expect(suggestNextPeriod(null, "2026-12-20")).toStrictEqual({
      start: "2026-12-20",
      end: "2027-01-19",
    });
  });

  it("uses a shorter month's last day before stepping back", () => {
    expect(suggestNextPeriod("2027-01-30", "2027-01-01")).toStrictEqual({
      start: "2027-01-31",
      end: "2027-02-27",
    });
  });

  it("handles leap years and month ends", () => {
    expect(suggestNextPeriod("2028-01-30", "2028-01-01")).toStrictEqual({
      start: "2028-01-31",
      end: "2028-02-28",
    });
    expect(suggestNextPeriod("2026-12-31", "2026-12-01")).toStrictEqual({
      start: "2027-01-01",
      end: "2027-01-31",
    });
  });
});

describe(periodsOverlap, () => {
  const dec = { startDate: "2026-12-15", endDate: "2027-01-14" };

  it("does not count touching periods as overlapping", () => {
    expect(
      periodsOverlap(dec, { startDate: "2027-01-15", endDate: "2027-02-14" })
    ).toBeFalsy();
    expect(
      periodsOverlap(dec, { startDate: "2026-11-15", endDate: "2026-12-14" })
    ).toBeFalsy();
  });

  it("counts a shared day as overlapping", () => {
    expect(
      periodsOverlap(dec, { startDate: "2027-01-14", endDate: "2027-02-13" })
    ).toBeTruthy();
    expect(
      periodsOverlap(dec, { startDate: "2026-12-01", endDate: "2026-12-15" })
    ).toBeTruthy();
  });

  it("counts containment as overlapping", () => {
    expect(
      periodsOverlap(dec, { startDate: "2026-12-20", endDate: "2026-12-21" })
    ).toBeTruthy();
    expect(
      periodsOverlap(dec, { startDate: "2026-01-01", endDate: "2027-12-31" })
    ).toBeTruthy();
  });
});

describe("formatPeriodDates and periodDisplayName", () => {
  it("shows short dates within one year", () => {
    expect(formatPeriodDates("2026-07-01", "2026-07-14")).toBe(
      "Jul 1 – Jul 14"
    );
  });

  it("adds years when crossing a year", () => {
    expect(formatPeriodDates("2026-12-15", "2027-01-14")).toBe(
      "Dec 15, 2026 – Jan 14, 2027"
    );
  });

  it("prefers the name, falling back to the dates", () => {
    const dates = { startDate: "2026-07-01", endDate: "2026-07-14" };

    expect(periodDisplayName({ ...dates, name: "Holiday" })).toBe("Holiday");
    expect(periodDisplayName({ ...dates, name: null })).toBe("Jul 1 – Jul 14");
    expect(periodDisplayName({ ...dates, name: "  " })).toBe("Jul 1 – Jul 14");
  });
});

describe("any suggested period", () => {
  test.prop([date(), date()])(
    "follows the latest one without a gap and lasts a month",
    (latestEnd, today) => {
      const { start, end } = suggestNextPeriod(latestEnd, today);

      expect(start).toBe(shiftDays(latestEnd, 1));
      expect(
        end >= shiftDays(start, 27) && end <= shiftDays(start, 30)
      ).toBeTruthy();
    }
  );
});

describe("any two periods", () => {
  test.prop([
    period(),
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

      expect(periodsOverlap(a, b)).toBe(sharesDay);
      expect(periodsOverlap(b, a)).toBe(sharesDay);
    }
  );
});
