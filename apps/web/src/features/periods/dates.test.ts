import { describe, expect, it } from "vite-plus/test";

import {
  formatPeriodDates,
  periodDisplayName,
  periodsOverlap,
  suggestNextPeriod,
} from "./dates.ts";

describe("suggestNextPeriod", () => {
  it("starts the day after the latest period and runs one month", () => {
    expect(suggestNextPeriod("2026-12-14", "2026-12-20")).toEqual({
      start: "2026-12-15",
      end: "2027-01-14",
    });
  });

  it("starts today when there are no periods", () => {
    expect(suggestNextPeriod(null, "2026-12-20")).toEqual({
      start: "2026-12-20",
      end: "2027-01-19",
    });
  });

  it("uses a shorter month's last day before stepping back", () => {
    // Jan 31 + 1 month -> Feb 28, minus a day -> Feb 27.
    expect(suggestNextPeriod("2027-01-30", "2027-01-01")).toEqual({
      start: "2027-01-31",
      end: "2027-02-27",
    });
  });

  it("handles leap years and month ends", () => {
    expect(suggestNextPeriod("2028-01-30", "2028-01-01")).toEqual({
      start: "2028-01-31",
      end: "2028-02-28",
    });
    expect(suggestNextPeriod("2026-12-31", "2026-12-01")).toEqual({
      start: "2027-01-01",
      end: "2027-01-31",
    });
  });
});

describe("periodsOverlap", () => {
  const dec = { startDate: "2026-12-15", endDate: "2027-01-14" };

  it("does not count touching periods as overlapping", () => {
    expect(periodsOverlap(dec, { startDate: "2027-01-15", endDate: "2027-02-14" })).toBe(false);
    expect(periodsOverlap(dec, { startDate: "2026-11-15", endDate: "2026-12-14" })).toBe(false);
  });

  it("counts a shared day as overlapping", () => {
    expect(periodsOverlap(dec, { startDate: "2027-01-14", endDate: "2027-02-13" })).toBe(true);
    expect(periodsOverlap(dec, { startDate: "2026-12-01", endDate: "2026-12-15" })).toBe(true);
  });

  it("counts containment as overlapping", () => {
    expect(periodsOverlap(dec, { startDate: "2026-12-20", endDate: "2026-12-21" })).toBe(true);
    expect(periodsOverlap(dec, { startDate: "2026-01-01", endDate: "2027-12-31" })).toBe(true);
  });
});

describe("formatPeriodDates and periodDisplayName", () => {
  it("shows short dates within one year", () => {
    expect(formatPeriodDates("2026-07-01", "2026-07-14")).toBe("Jul 1 – Jul 14");
  });

  it("adds years when crossing a year", () => {
    expect(formatPeriodDates("2026-12-15", "2027-01-14")).toBe("Dec 15, 2026 – Jan 14, 2027");
  });

  it("prefers the name, falling back to the dates", () => {
    const dates = { startDate: "2026-07-01", endDate: "2026-07-14" };
    expect(periodDisplayName({ ...dates, name: "Holiday" })).toBe("Holiday");
    expect(periodDisplayName({ ...dates, name: null })).toBe("Jul 1 – Jul 14");
    expect(periodDisplayName({ ...dates, name: "  " })).toBe("Jul 1 – Jul 14");
  });
});
