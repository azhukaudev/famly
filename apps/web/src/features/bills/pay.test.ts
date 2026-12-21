import { getTableColumns } from "drizzle-orm";
import { drizzle } from "drizzle-orm/sqlite-proxy";
import { describe, expect, it } from "vite-plus/test";

import { family, spend } from "#/db/schema.ts";

import { spendSelection } from "./pay.ts";

// Insert-select writes values by position, so the selection must list every spend column in
// table order, each with its own value.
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

  it("covers every spend column, in order", () => {
    expect(Object.keys(spendSelection(values))).toEqual(Object.keys(getTableColumns(spend)));
  });

  it("puts each value in its own column", () => {
    const db = drizzle(async () => ({ rows: [] }));
    const { params } = db.select(spendSelection(values)).from(family).toSQL();
    // In column order: id, (family id comes from the row), category, amount, date, note,
    // created by, bill. The timestamps are SQL, not values.
    expect(params).toEqual([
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
