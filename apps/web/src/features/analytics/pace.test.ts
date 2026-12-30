import { fc, test } from "@fast-check/vitest";
import { describe, expect, it } from "vite-plus/test";

import { amount, budget as anyBudget } from "#/testing/arbitraries.ts";
import { shiftDays } from "#/testing/dates.ts";

import { buildPace } from "./pace.ts";

const budget = {
  startDate: "2027-01-01",
  endDate: "2027-01-10",
  today: "2027-01-04",
};

const everyday = (date: string, spent: number) => ({
  date,
  total: spent,
  everyday: spent,
});

const billPayment = (date: string, paid: number) => ({
  date,
  total: paid,
  everyday: 0,
});

const HUNDRED_A_DAY = [
  everyday("2027-01-01", 150),
  everyday("2027-01-03", 250),
];

type Input = Parameters<typeof buildPace>[0];

const build = (input: Partial<Input>) =>
  buildPace({
    ...budget,
    earned: 2000,
    toPay: 0,
    days: HUNDRED_A_DAY,
    ...input,
  });

const projectedOn = (date: string, input: Partial<Input>) =>
  build(input).points.find((point) => point.date === date)?.projected;

describe("buildPace points", () => {
  it("has a point per day of the budget, spent and projected joined at today", () => {
    expect(build({}).points).toStrictEqual([
      { date: "2027-01-01", spent: 150, projected: null },
      { date: "2027-01-02", spent: 150, projected: null },
      { date: "2027-01-03", spent: 400, projected: null },
      { date: "2027-01-04", spent: 400, projected: 400 },
      { date: "2027-01-05", spent: null, projected: 500 },
      { date: "2027-01-06", spent: null, projected: 600 },
      { date: "2027-01-07", spent: null, projected: 700 },
      { date: "2027-01-08", spent: null, projected: 800 },
      { date: "2027-01-09", spent: null, projected: 900 },
      { date: "2027-01-10", spent: null, projected: 1000 },
    ]);
  });

  it("rounds projected amounts", () => {
    const days = [everyday("2027-01-02", 10)];

    expect(projectedOn("2027-01-05", { days })).toBe(13);
    expect(projectedOn("2027-01-06", { days })).toBe(15);
  });

  it("counts a future-dated spend once, from its own day", () => {
    const days = [...HUNDRED_A_DAY, everyday("2027-01-07", 50)];

    expect(projectedOn("2027-01-04", { days })).toBe(400);
    expect(projectedOn("2027-01-06", { days })).toBe(600);
    expect(projectedOn("2027-01-07", { days })).toBe(750);
    expect(projectedOn("2027-01-10", { days })).toBe(1050);
  });
});

describe("buildPace outcome", () => {
  it("runs out on the first day the projection reaches the limit", () => {
    expect(build({ earned: 750 }).outcome).toStrictEqual({
      kind: "runs-out",
      date: "2027-01-08",
    });
    expect(build({ earned: 700 }).outcome).toStrictEqual({
      kind: "runs-out",
      date: "2027-01-07",
    });
  });

  it("runs out today when everything is spent and the pace goes on", () => {
    expect(build({ earned: 400 }).outcome).toStrictEqual({
      kind: "runs-out",
      date: "2027-01-04",
    });
  });

  it("lasts with what the projection leaves", () => {
    expect(build({ earned: 1300 }).outcome).toStrictEqual({
      kind: "lasts",
      left: 300,
    });
  });

  it("lasts with nothing left when the last day lands exactly on the limit", () => {
    expect(build({ earned: 1000 }).outcome).toStrictEqual({
      kind: "lasts",
      left: 0,
    });
  });

  it("isn't pushed over the limit by floating point", () => {
    const { outcome } = buildPace({
      startDate: "2027-02-01",
      endDate: "2027-02-28",
      today: "2027-02-07",
      earned: 116,
      toPay: 0,
      days: [everyday("2027-02-01", 29)],
    });

    expect(outcome).toStrictEqual({ kind: "lasts", left: 0 });
  });

  it("doesn't let a paid bill change the pace", () => {
    const days = [...HUNDRED_A_DAY, billPayment("2027-01-02", 5000)];

    expect(projectedOn("2027-01-10", { days })).toBe(6000);
    expect(build({ days, earned: 6300 }).outcome).toStrictEqual({
      kind: "lasts",
      left: 300,
    });
  });

  it("runs out earlier when bills are still to pay", () => {
    expect(build({ earned: 900 }).outcome).toStrictEqual({
      kind: "runs-out",
      date: "2027-01-09",
    });

    const withBills = build({ earned: 900, toPay: 250 });

    expect(withBills.limit).toBe(650);
    expect(withBills.outcome).toStrictEqual({
      kind: "runs-out",
      date: "2027-01-07",
    });
  });

  it("is over once more than the limit is spent", () => {
    expect(build({ earned: 350 }).outcome).toStrictEqual({
      kind: "over",
      by: 50,
    });
    expect(build({ earned: 1000, toPay: 700 }).outcome).toStrictEqual({
      kind: "over",
      by: 100,
    });
  });

  it("has no limit without income", () => {
    const pace = build({ earned: 0, toPay: 300 });

    expect(pace.limit).toBeNull();
    expect(pace.outcome).toStrictEqual({ kind: "no-income" });
    expect(pace.points).toHaveLength(10);
  });

  it("keeps everything without spends", () => {
    const pace = build({ days: [] });

    expect(pace.outcome).toStrictEqual({ kind: "lasts", left: 2000 });
    expect(pace.points[3]).toStrictEqual({
      date: "2027-01-04",
      spent: 0,
      projected: 0,
    });
  });
});

describe("buildPace at the edges of the budget", () => {
  it("projects the whole budget from the first day", () => {
    const pace = build({
      today: "2027-01-01",
      days: [everyday("2027-01-01", 100)],
      earned: 450,
    });

    expect(pace.points[0]).toStrictEqual({
      date: "2027-01-01",
      spent: 100,
      projected: 100,
    });
    expect(pace.points[9]).toStrictEqual({
      date: "2027-01-10",
      spent: null,
      projected: 1000,
    });
    expect(pace.outcome).toStrictEqual({
      kind: "runs-out",
      date: "2027-01-05",
    });
  });

  it("has nothing left to project on the last day", () => {
    const pace = build({ today: "2027-01-10", earned: 500 });

    expect(pace.points[8]).toStrictEqual({
      date: "2027-01-09",
      spent: 400,
      projected: null,
    });
    expect(pace.points[9]).toStrictEqual({
      date: "2027-01-10",
      spent: 400,
      projected: 400,
    });
    expect(pace.outcome).toStrictEqual({ kind: "lasts", left: 100 });
  });
});

describe("buildPace outside the budget", () => {
  it("has only what was spent once the budget is over", () => {
    const days = [...HUNDRED_A_DAY, everyday("2027-01-10", 100)];
    const pace = build({ days, today: "2027-03-01", earned: 700, toPay: 50 });

    expect(pace.spent).toBe(500);
    expect(pace.points[8]).toStrictEqual({
      date: "2027-01-09",
      spent: 400,
      projected: null,
    });
    expect(pace.points[9]).toStrictEqual({
      date: "2027-01-10",
      spent: 500,
      projected: 500,
    });
    expect(pace.outcome).toStrictEqual({ kind: "lasts", left: 150 });
    expect(
      build({ days, today: "2027-03-01", earned: 450 }).outcome
    ).toStrictEqual({
      kind: "over",
      by: 50,
    });
  });

  it("has only spends dated ahead before the budget starts", () => {
    const pace = build({ today: "2026-12-01", earned: 1000 });

    expect(pace.spent).toBe(0);
    expect(pace.points[0]).toStrictEqual({
      date: "2027-01-01",
      spent: null,
      projected: 150,
    });
    expect(pace.points[9]).toStrictEqual({
      date: "2027-01-10",
      spent: null,
      projected: 400,
    });
    expect(pace.outcome).toStrictEqual({ kind: "lasts", left: 600 });
    expect(build({ today: "2026-12-01", earned: 300 }).outcome).toStrictEqual({
      kind: "runs-out",
      date: "2027-01-03",
    });
  });
});

const spentSoFar = (data: Pick<Input, "days" | "today">) =>
  data.days
    .filter((day) => day.date <= data.today)
    .reduce((sum, day) => sum + day.total, 0);

const input = () =>
  anyBudget().chain(({ startDate, endDate }) => {
    const length =
      (Date.parse(endDate) - Date.parse(startDate)) / (24 * 60 * 60 * 1000);

    const dayInside = () =>
      fc
        .integer({ min: 0, max: length })
        .map((days) => shiftDays(startDate, days));

    const spends = fc
      .record({
        date: dayInside(),
        everyday: fc.nat(1_000_000),
        bill: fc.nat(1_000_000),
      })
      .map(({ bill, ...spent }) => ({
        ...spent,
        total: spent.everyday + bill,
      }));

    return fc
      .record({
        startDate: fc.constant(startDate),
        endDate: fc.constant(endDate),
        today: fc.oneof(
          { weight: 3, arbitrary: dayInside() },
          fc
            .integer({ min: 1, max: 40 })
            .map((days) => shiftDays(startDate, -days)),
          fc
            .integer({ min: 1, max: 40 })
            .map((days) => shiftDays(endDate, days))
        ),
        earned: fc.oneof(fc.constant(0), fc.nat(20_000_000), amount()),
        toPay: fc.nat(5_000_000),
        days: fc.uniqueArray(spends, {
          selector: (day) => day.date,
          maxLength: 20,
        }),
        left: fc.option(fc.integer({ min: -1, max: 1 }), { freq: 2 }),
      })
      .map(({ left, ...data }) =>
        left === null
          ? data
          : {
              ...data,
              earned: Math.max(0, spentSoFar(data) + data.toPay + left),
            }
      );
  });

describe("any budget", () => {
  test.prop([input()])(
    "has lines that join at today and never go down",
    (data) => {
      const { points } = buildPace(data);

      expect(points[0]?.date).toBe(data.startDate);
      expect(points.at(-1)?.date).toBe(data.endDate);

      const both = points.filter(
        (point) => point.spent !== null && point.projected !== null
      );

      const now = data.today > data.endDate ? data.endDate : data.today;

      expect(both.map((point) => point.date)).toStrictEqual(
        now < data.startDate ? [] : [now]
      );
      expect(both[0]?.spent).toBe(both[0]?.projected);

      const line = points.map(
        (point) => point.spent ?? point.projected ?? Number.NaN
      );

      expect(line).toStrictEqual(line.toSorted((a, b) => a - b));
    }
  );

  test.prop([input()])(
    "says the money is over exactly when Overview's Left is below zero",
    (data) => {
      fc.pre(data.earned > 0);
      const left = data.earned - spentSoFar(data) - data.toPay;
      const { outcome } = buildPace(data);

      expect(outcome.kind === "over").toBe(left < 0);
    }
  );

  test.prop([input()])("runs out on a day still ahead", (data) => {
    const { limit, points, outcome } = buildPace(data);
    fc.pre(outcome.kind === "runs-out");

    expect(outcome.date >= data.today).toBeTruthy();
    expect(outcome.date >= data.startDate).toBeTruthy();
    expect(outcome.date <= data.endDate).toBeTruthy();
    expect(points.at(-1)?.projected).toBeGreaterThanOrEqual(
      limit ?? Number.NaN
    );
  });

  test.prop([input()])(
    "leaves what the line says, give or take a cent",
    (data) => {
      const { limit, points, outcome } = buildPace(data);
      fc.pre(outcome.kind === "lasts");
      const atEnd = points.at(-1)?.projected ?? Number.NaN;

      expect(outcome.left).toBeGreaterThanOrEqual(0);
      expect(
        Math.abs((limit ?? Number.NaN) - atEnd - outcome.left)
      ).toBeLessThanOrEqual(1);
    }
  );
});
