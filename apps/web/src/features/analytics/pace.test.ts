import { describe, expect, it } from "vite-plus/test";

import { buildPace } from "./pace.ts";

// A 10-day period on its 4th day: 6 days are still ahead.
const period = { startDate: "2027-01-01", endDate: "2027-01-10", today: "2027-01-04" };

const everyday = (date: string, amount: number) => ({ date, total: amount, everyday: amount });
const billPayment = (date: string, amount: number) => ({ date, total: amount, everyday: 0 });

/** 400 in 4 days: 100 a day, so 1000 on the last day. */
const HUNDRED_A_DAY = [everyday("2027-01-01", 150), everyday("2027-01-03", 250)];

type Input = Parameters<typeof buildPace>[0];
const build = (input: Partial<Input>) =>
  buildPace({ ...period, earned: 2000, toPay: 0, days: HUNDRED_A_DAY, ...input });
const projectedOn = (date: string, input: Partial<Input>) =>
  build(input).points.find((point) => point.date === date)?.projected;

describe("buildPace points", () => {
  it("has a point per day of the period, spent and projected joined at today", () => {
    expect(build({}).points).toEqual([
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
    // 10 in 4 days is 2.5 a day.
    const days = [everyday("2027-01-02", 10)];
    expect(projectedOn("2027-01-05", { days })).toBe(13); // 12.5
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
    expect(build({ earned: 750 }).outcome).toEqual({ kind: "runs-out", date: "2027-01-08" });
    // Exactly the limit already means nothing is left.
    expect(build({ earned: 700 }).outcome).toEqual({ kind: "runs-out", date: "2027-01-07" });
  });

  it("runs out today when everything is spent and the pace goes on", () => {
    expect(build({ earned: 400 }).outcome).toEqual({ kind: "runs-out", date: "2027-01-04" });
  });

  it("lasts with what the projection leaves", () => {
    expect(build({ earned: 1300 }).outcome).toEqual({ kind: "lasts", left: 300 });
  });

  it("lasts with nothing left when the last day lands exactly on the limit", () => {
    expect(build({ earned: 1000 }).outcome).toEqual({ kind: "lasts", left: 0 });
  });

  it("isn't pushed over the limit by floating point", () => {
    // 29 / 7 * 21 is a hair above 87, which would end the money before the month does.
    const outcome = buildPace({
      startDate: "2027-02-01",
      endDate: "2027-02-28",
      today: "2027-02-07",
      earned: 116,
      toPay: 0,
      days: [everyday("2027-02-01", 29)],
    }).outcome;
    expect(outcome).toEqual({ kind: "lasts", left: 0 });
  });

  it("doesn't let a paid bill change the pace", () => {
    // Rent takes 5000 off the money, but the days ahead still cost 100 each.
    const days = [...HUNDRED_A_DAY, billPayment("2027-01-02", 5000)];
    expect(projectedOn("2027-01-10", { days })).toBe(6000);
    expect(build({ days, earned: 6300 }).outcome).toEqual({ kind: "lasts", left: 300 });
  });

  it("runs out earlier when bills are still to pay", () => {
    expect(build({ earned: 900 }).outcome).toEqual({ kind: "runs-out", date: "2027-01-09" });
    const withBills = build({ earned: 900, toPay: 250 });
    expect(withBills.limit).toBe(650);
    expect(withBills.outcome).toEqual({ kind: "runs-out", date: "2027-01-07" });
  });

  it("is over once more than the limit is spent", () => {
    expect(build({ earned: 350 }).outcome).toEqual({ kind: "over", by: 50 });
    expect(build({ earned: 1000, toPay: 700 }).outcome).toEqual({ kind: "over", by: 100 });
  });

  it("has no limit without income", () => {
    const pace = build({ earned: 0, toPay: 300 });
    expect(pace.limit).toBeNull();
    expect(pace.outcome).toEqual({ kind: "no-income" });
    expect(pace.points).toHaveLength(10);
  });

  it("keeps everything without spends", () => {
    const pace = build({ days: [] });
    expect(pace.outcome).toEqual({ kind: "lasts", left: 2000 });
    expect(pace.points[3]).toEqual({ date: "2027-01-04", spent: 0, projected: 0 });
  });
});

describe("buildPace at the edges of the period", () => {
  it("projects the whole period from the first day", () => {
    const pace = build({ today: "2027-01-01", days: [everyday("2027-01-01", 100)], earned: 450 });
    expect(pace.points[0]).toEqual({ date: "2027-01-01", spent: 100, projected: 100 });
    expect(pace.points[9]).toEqual({ date: "2027-01-10", spent: null, projected: 1000 });
    expect(pace.outcome).toEqual({ kind: "runs-out", date: "2027-01-05" });
  });

  it("has nothing left to project on the last day", () => {
    const pace = build({ today: "2027-01-10", earned: 500 });
    expect(pace.points[8]).toEqual({ date: "2027-01-09", spent: 400, projected: null });
    expect(pace.points[9]).toEqual({ date: "2027-01-10", spent: 400, projected: 400 });
    expect(pace.outcome).toEqual({ kind: "lasts", left: 100 });
  });
});
