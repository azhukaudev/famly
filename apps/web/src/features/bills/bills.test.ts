import { fc, test } from "@fast-check/vitest";
import { describe, expect, it } from "vite-plus/test";

import { amount } from "#/testing/arbitraries.ts";

import { billsForBudget, overridesToSave, toPayTotal } from "./bills.ts";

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

const budget = { endDate: "2026-12-31" };

describe(billsForBudget, () => {
  it("has bills added on or before the budget's last day", () => {
    const later = { ...power, id: "later", createdDate: "2027-01-01" };
    const lastDay = { ...power, id: "last-day", createdDate: "2026-12-31" };

    const ids = billsForBudget([rent, later, lastDay], budget, []).map(
      (item) => item.id
    );

    expect(ids).toStrictEqual(["rent", "last-day"]);
  });

  it("uses the usual amount, unpaid, without a budget row", () => {
    expect(billsForBudget([rent], budget, [])).toStrictEqual([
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

  it("uses this budget's amount when set", () => {
    const [item] = billsForBudget([power], budget, [
      { billId: "power", amount: 7300 },
    ]);

    expect(item).toMatchObject({
      usualAmount: 6000,
      override: 7300,
      amount: 7300,
    });
  });

  it("is paid by its spends in the budget, summed", () => {
    const [item] = billsForBudget(
      [rent],
      budget,
      [],
      [
        { billId: "rent", total: 49_000 },
        { billId: "rent", total: 1000 },
      ]
    );

    expect(item).toMatchObject({ amount: 50_000, paidAmount: 50_000, left: 0 });
  });

  it("still needs what its spends don't cover", () => {
    const raised = billsForBudget(
      [rent],
      budget,
      [{ billId: "rent", amount: 70_000 }],
      [{ billId: "rent", total: 50_000 }]
    );

    expect(raised[0]).toMatchObject({
      amount: 70_000,
      paidAmount: 50_000,
      left: 20_000,
    });

    const tiny = billsForBudget(
      [rent],
      budget,
      [],
      [{ billId: "rent", total: 1 }]
    );

    expect(tiny[0]?.left).toBe(49_999);
  });

  it("needs nothing more when paid over the amount", () => {
    const [item] = billsForBudget(
      [rent],
      budget,
      [],
      [{ billId: "rent", total: 60_000 }]
    );

    expect(item?.left).toBe(0);
  });

  it("ignores rows of other bills", () => {
    const [item] = billsForBudget(
      [rent],
      budget,
      [{ billId: "power", amount: 1 }],
      [{ billId: "power", total: 1 }]
    );

    expect(item).toMatchObject({ amount: 50_000, paidAmount: null });
  });
});

describe(toPayTotal, () => {
  it("adds up what the bills still need", () => {
    const items = billsForBudget([rent, power], budget, [
      { billId: "power", amount: 7300 },
    ]);

    expect(toPayTotal(items)).toBe(57_300);

    const paid = billsForBudget(
      [rent, power],
      budget,
      [],
      [{ billId: "rent", total: 50_000 }]
    );

    expect(toPayTotal(paid)).toBe(6000);
  });

  it("counts only the missing part of a part-paid bill", () => {
    const items = billsForBudget(
      [rent, power],
      budget,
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
  it("keeps only the budget's bills, the last amount winning", () => {
    const items = billsForBudget([rent, power], budget, []);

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
        billsForBudget([bill], budget, overrides, payments)
      );

      expect(before).toBeGreaterThanOrEqual(0);
      expect(before).toBeLessThanOrEqual(override ?? usual);

      const all = [...payments, { billId: rent.id, total: before }];

      expect(toPayTotal(billsForBudget([bill], budget, overrides, all))).toBe(
        0
      );
    }
  );
});
