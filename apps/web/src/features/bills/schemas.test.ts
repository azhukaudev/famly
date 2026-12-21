import { describe, expect, it } from "vite-plus/test";

import { billInput, periodBillsInput } from "./schemas.ts";

describe("billInput", () => {
  it("trims the name and keeps an empty category", () => {
    expect(billInput.parse({ name: "  Rent ", amount: 50_000, categoryId: null })).toEqual({
      name: "Rent",
      amount: 50_000,
      categoryId: null,
    });
  });

  it("needs a name and an amount above 0", () => {
    expect(billInput.safeParse({ name: " ", amount: 1, categoryId: null }).success).toBe(false);
    expect(billInput.safeParse({ name: "Rent", amount: 0, categoryId: null }).success).toBe(false);
    expect(billInput.safeParse({ name: "Rent", amount: 1.5, categoryId: null }).success).toBe(
      false,
    );
  });
});

describe("periodBillsInput", () => {
  it("takes null for the usual amount, and only amounts above 0", () => {
    const bills = [{ billId: "a", amount: null }];
    expect(periodBillsInput.parse({ periodId: "p", bills })).toEqual({ periodId: "p", bills });
    expect(
      periodBillsInput.safeParse({ periodId: "p", bills: [{ billId: "a", amount: 0 }] }).success,
    ).toBe(false);
  });
});
