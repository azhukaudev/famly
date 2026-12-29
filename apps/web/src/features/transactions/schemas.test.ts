import { describe, expect, it } from "vite-plus/test";

import { transactionInput } from "./schemas.ts";

const shared = { amount: 500, date: "2026-12-21", note: null };
const spend = { ...shared, kind: "spend", categoryId: null, billId: null };
const income = { ...shared, kind: "income" };

describe("the transaction form's input", () => {
  it("takes a spend with a category and a bill, or with none", () => {
    const linked = { ...spend, categoryId: "food", billId: "rent" };

    expect(transactionInput.parse(linked)).toStrictEqual(linked);
    expect(transactionInput.parse(spend)).toStrictEqual(spend);
  });

  it("needs a spend to say which category and bill it has", () => {
    const { categoryId: _, ...withoutCategory } = spend;
    const { billId: __, ...withoutBill } = spend;

    expect(transactionInput.safeParse(withoutCategory).success).toBeFalsy();
    expect(transactionInput.safeParse(withoutBill).success).toBeFalsy();
  });

  it("rejects an empty bill id", () => {
    expect(
      transactionInput.safeParse({ ...spend, billId: "" }).success
    ).toBeFalsy();
  });

  it("drops an income's category and bill", () => {
    expect(
      transactionInput.parse({ ...income, categoryId: "food", billId: "rent" })
    ).toStrictEqual(income);
  });

  it("rejects a kind it doesn't know, or none", () => {
    expect(
      transactionInput.safeParse({ ...spend, kind: "transfer" }).success
    ).toBeFalsy();
    expect(transactionInput.safeParse(shared).success).toBeFalsy();
  });
});
