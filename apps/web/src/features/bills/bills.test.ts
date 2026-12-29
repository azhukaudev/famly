import { fc, test } from "@fast-check/vitest";
import { describe, expect, it } from "vite-plus/test";

import { amount } from "#/testing/arbitraries.ts";

import { billsForPeriod, overridesToSave, toPayTotal } from "./bills.ts";

const rent = {
  id: "rent",
  name: "Rent",
  amount: 50_000,
  createdDate: "2026-11-01",
};

const power = {
  id: "power",
  name: "Power",
  amount: 6000,
  createdDate: "2026-12-10",
};

const period = { endDate: "2026-12-31" };

describe(billsForPeriod, () => {
  it("has bills added on or before the period's last day", () => {
    const later = { ...power, id: "later", createdDate: "2027-01-01" };
    const lastDay = { ...power, id: "last-day", createdDate: "2026-12-31" };

    const ids = billsForPeriod([rent, later, lastDay], period, []).map(
      (item) => item.id
    );

    expect(ids).toStrictEqual(["rent", "last-day"]);
  });

  it("uses the usual amount, unpaid, without a period row", () => {
    expect(billsForPeriod([rent], period, [])).toStrictEqual([
      {
        ...rent,
        usualAmount: 50_000,
        override: null,
        amount: 50_000,
        paidAmount: null,
        left: 50_000,
      },
    ]);
  });

  it("uses this period's amount when set", () => {
    const [item] = billsForPeriod([power], period, [
      { billId: "power", amount: 7300 },
    ]);

    expect(item).toMatchObject({
      usualAmount: 6000,
      override: 7300,
      amount: 7300,
    });
  });

  it("is paid by its spends in the period, summed", () => {
    const [item] = billsForPeriod(
      [rent],
      period,
      [],
      [
        { billId: "rent", total: 49_000 },
        { billId: "rent", total: 1000 },
      ]
    );

    expect(item).toMatchObject({ amount: 50_000, paidAmount: 50_000, left: 0 });
  });

  it("still needs what its spends don't cover", () => {
    const raised = billsForPeriod(
      [rent],
      period,
      [{ billId: "rent", amount: 70_000 }],
      [{ billId: "rent", total: 50_000 }]
    );

    expect(raised[0]).toMatchObject({
      amount: 70_000,
      paidAmount: 50_000,
      left: 20_000,
    });

    const tiny = billsForPeriod(
      [rent],
      period,
      [],
      [{ billId: "rent", total: 1 }]
    );

    expect(tiny[0]?.left).toBe(49_999);
  });

  it("needs nothing more when paid over the amount", () => {
    const [item] = billsForPeriod(
      [rent],
      period,
      [],
      [{ billId: "rent", total: 60_000 }]
    );

    expect(item?.left).toBe(0);
  });

  it("ignores rows of other bills", () => {
    const [item] = billsForPeriod(
      [rent],
      period,
      [{ billId: "power", amount: 1 }],
      [{ billId: "power", total: 1 }]
    );

    expect(item).toMatchObject({ amount: 50_000, paidAmount: null });
  });
});

describe(toPayTotal, () => {
  it("adds up what the bills still need", () => {
    const items = billsForPeriod([rent, power], period, [
      { billId: "power", amount: 7300 },
    ]);

    expect(toPayTotal(items)).toBe(57_300);

    const paid = billsForPeriod(
      [rent, power],
      period,
      [],
      [{ billId: "rent", total: 50_000 }]
    );

    expect(toPayTotal(paid)).toBe(6000);
  });

  it("counts only the missing part of a part-paid bill", () => {
    const items = billsForPeriod(
      [rent, power],
      period,
      [{ billId: "rent", amount: 70_000 }],
      [{ billId: "rent", total: 50_000 }]
    );

    expect(toPayTotal(items)).toBe(26_000);
  });

  it("is 0 without bills", () => {
    expect(toPayTotal([])).toBe(0);
  });
});

describe(overridesToSave, () => {
  it("keeps only the period's bills, the last amount winning", () => {
    const items = billsForPeriod([rent, power], period, []);

    expect(
      overridesToSave(items, [
        { billId: "rent", amount: 1 },
        { billId: "someone-elses", amount: 5 },
        { billId: "rent", amount: 2 },
        { billId: "power", amount: null },
      ])
    ).toStrictEqual([
      { billId: "rent", amount: 2 },
      { billId: "power", amount: null },
    ]);
  });
});

describe("any bill", () => {
  test.prop([
    amount(),
    fc.option(amount()),
    fc.array(amount(), { maxLength: 5 }),
  ])(
    "is paid in full by paying what's left, however it was paid before",
    (usual, override, paid) => {
      const bill = { ...rent, amount: usual };
      const overrides = [{ billId: rent.id, amount: override }];
      const payments = paid.map((total) => ({ billId: rent.id, total }));

      const before = toPayTotal(
        billsForPeriod([bill], period, overrides, payments)
      );

      expect(before).toBeGreaterThanOrEqual(0);
      expect(before).toBeLessThanOrEqual(override ?? usual);

      const all = [...payments, { billId: rent.id, total: before }];

      expect(toPayTotal(billsForPeriod([bill], period, overrides, all))).toBe(
        0
      );
    }
  );
});
