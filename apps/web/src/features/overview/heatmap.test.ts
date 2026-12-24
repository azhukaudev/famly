import { fc, test } from "@fast-check/vitest";
import { describe, expect, it } from "vite-plus/test";

import { amount, date } from "#/test/arbitraries.ts";
import { shiftDays } from "#/test/dates.ts";
import { buildHeatmap, heatmapStart } from "./heatmap.ts";

// 2026-12-20 is a Sunday.
const TODAY = "2026-12-20";

/** Levels of the given totals, placed on Dec 1, 2, 3, … */
function levels(totals: Array<number>) {
  const dates = totals.map((_, index) => `2026-12-0${index + 1}`);
  const result = buildHeatmap(
    TODAY,
    totals.map((total, index) => ({ date: dates[index] ?? "", total })),
  ).flatMap((week) => week.days);
  return dates.map((date) => result.find((d) => d?.date === date)?.level);
}

describe("heatmapStart", () => {
  it("is the Monday 52 weeks before this week's Monday", () => {
    expect(heatmapStart(TODAY)).toBe("2025-12-15");
    expect(heatmapStart("2026-12-14")).toBe("2025-12-15"); // a Monday
  });
});

describe("buildHeatmap", () => {
  const weeks = buildHeatmap(TODAY, []);
  const days = weeks.flatMap((week) => week.days);

  it("has 53 week columns of 7 days, Monday first", () => {
    expect(weeks).toHaveLength(53);
    expect(weeks.every((week) => week.days.length === 7)).toBe(true);
    expect(weeks[52]?.days[6]?.date).toBe(TODAY);
  });

  it("covers exactly the last year, ending today", () => {
    const shown = days.filter((day) => day !== null).map((day) => day.date);
    expect(shown[0]).toBe("2025-12-21");
    expect(shown.at(-1)).toBe(TODAY);
    expect(shown).toHaveLength(365);
    expect(shown).not.toContain("2025-12-20");
  });

  it("leaves days after today empty", () => {
    const thursday = buildHeatmap("2026-12-17", []);
    expect(thursday.at(-1)?.days.map((day) => day?.date ?? null)).toEqual([
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
      null,
      null,
      null,
    ]);
  });

  it("labels the week where a month starts", () => {
    const labels = weeks.map((week) => week.month).filter((month) => month !== null);
    expect(labels).toEqual([
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ]);
    // 2026-02-01 is a Sunday, so its week starts on Jan 26.
    expect(weeks.find((week) => week.month === "Feb")?.days[0]?.date).toBe("2026-01-26");
  });

  it("puts each total on its day, level 0 without spends", () => {
    const result = buildHeatmap(TODAY, [{ date: "2026-12-14", total: 500 }]);
    const day = result.flatMap((week) => week.days).find((d) => d?.date === "2026-12-14");
    expect(day).toEqual({ date: "2026-12-14", total: 500, level: 4 });
    expect(result[0]?.days.find((d) => d !== null)?.level).toBe(0);
  });

  it("ignores totals outside the range", () => {
    const result = buildHeatmap(TODAY, [{ date: "2025-01-01", total: 500 }]);
    expect(result.flatMap((week) => week.days).some((d) => (d?.total ?? 0) > 0)).toBe(false);
  });

  it("shades shown days without counting hidden ones", () => {
    const shown = [
      { date: "2026-12-01", total: 100 },
      { date: "2026-12-02", total: 200 },
    ];
    // In the first column's week but more than a year ago, so not shown.
    const hidden = { date: "2025-12-16", total: 1 };
    const levels = (totals: typeof shown) =>
      buildHeatmap(TODAY, totals)
        .flatMap((week) => week.days)
        .map((day) => day?.level ?? null);
    expect(levels([hidden, ...shown])).toEqual(levels(shown));
  });

  it("ranks days by quartile, so one big day doesn't wash out the rest", () => {
    const totals = [
      { date: "2026-12-01", total: 100 },
      { date: "2026-12-02", total: 200 },
      { date: "2026-12-03", total: 300 },
      { date: "2026-12-04", total: 400 },
      { date: "2026-12-05", total: 100_000 }, // rent
    ];
    const result = buildHeatmap(TODAY, totals).flatMap((week) => week.days);
    const level = (date: string) => result.find((d) => d?.date === date)?.level;
    expect(level("2026-12-01")).toBe(1);
    expect(level("2026-12-02")).toBe(2);
    expect(level("2026-12-03")).toBe(3);
    expect(level("2026-12-04")).toBe(4);
    expect(level("2026-12-05")).toBe(4);
  });

  it("gives equal totals the same shade as the biggest day", () => {
    expect(levels([500])).toEqual([4]);
    expect(levels([500, 500])).toEqual([4, 4]);
    expect(levels([100, 500, 500])).toEqual([1, 4, 4]);
  });

  it("starts at the first column when a leap year doesn't fit", () => {
    // A Monday with Feb 29 in the past year: 53 columns hold 365 of its 366 days.
    const monday = "2028-03-06";
    const shown = buildHeatmap(monday, [])
      .flatMap((week) => week.days)
      .flatMap((day) => (day ? [day.date] : []));
    expect(shown[0]).toBe(heatmapStart(monday));
    expect(shown[0]).toBe("2027-03-08");
    expect(shown.at(-1)).toBe(monday);
    expect(shown).toContain("2028-02-29");
  });
});

describe("any year", () => {
  test.prop([date()])("shows every day once, in order, up to today", (today) => {
    const weeks = buildHeatmap(today, []);
    const shown = weeks.flatMap((week) => week.days).flatMap((day) => (day ? [day.date] : []));
    expect(weeks).toHaveLength(53);
    expect(shown.at(-1)).toBe(today);
    expect(shown).toEqual(shown.map((_, index) => shiftDays(shown[0] ?? "", index)));
    expect(shown.length).toBeGreaterThanOrEqual(365);
  });

  test.prop([fc.array(amount(), { minLength: 1, maxLength: 9 })])(
    "never shades a day lighter than one with less spent",
    (totals) => {
      const byTotal = levels([...totals].sort((a, b) => a - b)).map((level) => level ?? 0);
      expect(byTotal).toEqual([...byTotal].sort((a, b) => a - b));
      expect(byTotal.at(-1)).toBe(4);
      expect(byTotal[0]).toBeGreaterThan(0);
    },
  );
});
