import { getTableColumns } from "drizzle-orm";
import { QueryBuilder } from "drizzle-orm/sqlite-core";
import { describe, expect, it } from "vite-plus/test";

import { household, transaction } from "#/db/schema.ts";

import { spendSelection } from "./pay.ts";

describe("Paid's insert-select", () => {
  const values = {
    spendId: "spend-id",
    billId: "bill-id",
    categoryId: "category-id",
    amount: 123,
    date: "2026-12-21",
    note: "Rent",
    memberId: "member-id",
  };

  it("covers every column of a transaction, in order", () => {
    expect(Object.keys(spendSelection(values))).toStrictEqual(
      Object.keys(getTableColumns(transaction))
    );
  });

  it("puts each value in its own column", () => {
    const { params } = new QueryBuilder()
      .select(spendSelection(values))
      .from(household)
      .toSQL();

    expect(params).toStrictEqual([
      values.spendId,
      values.categoryId,
      values.amount,
      values.date,
      values.note,
      values.memberId,
      values.billId,
    ]);
  });
});
