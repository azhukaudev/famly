import { sql } from "drizzle-orm";

import { family } from "#/db/schema.ts";

// What Paid inserts. Insert-select writes values by position, so the selection lists every
// column of the spend table in table order (pay.test.ts checks that).

type PayValues = {
  spendId: string;
  billId: string;
  categoryId: string | null;
  amount: number;
  date: string;
  note: string;
  memberId: string;
};

const now = sql<Date>`cast(unixepoch('subsecond') * 1000 as integer)`;

/** The new spend, selected from the family's own row so it gives exactly one row. */
export function spendSelection(values: PayValues) {
  return {
    id: sql<string>`${values.spendId}`.as("id"),
    familyId: family.id,
    categoryId: sql<string | null>`${values.categoryId}`.as("category_id"),
    amount: sql<number>`${values.amount}`.as("amount"),
    date: sql<string>`${values.date}`.as("date"),
    note: sql<string>`${values.note}`.as("note"),
    createdById: sql<string>`${values.memberId}`.as("created_by_id"),
    billId: sql<string>`${values.billId}`.as("bill_id"),
    paidDeletedBill: sql<boolean>`0`.as("paid_deleted_bill"),
    createdAt: now.as("created_at"),
    updatedAt: now.as("updated_at"),
  };
}
