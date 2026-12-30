import { sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";

import { household } from "#/db/schema.ts";

interface PayValues {
  spendId: string;
  billId: string;
  categoryId: string | null;
  amount: SQL | number;
  date: string;
  note: string;
  memberId: string;
}

const now = sql<Date>`cast(unixepoch('subsecond') * 1000 as integer)`;

/**
 * The new spend that Paid inserts, selected from the household's own row so it gives exactly one row.
 * Insert-select writes values by position, so this lists every column of the transaction table in
 * table order (pay.test.ts checks that).
 */
export const spendSelection = (values: PayValues) => ({
  id: sql<string>`${values.spendId}`.as("id"),
  householdId: household.id,
  kind: sql<"spend">`'spend'`.as("kind"),
  categoryId: sql<string | null>`${values.categoryId}`.as("category_id"),
  amount: sql<number>`${values.amount}`.as("amount"),
  date: sql<string>`${values.date}`.as("date"),
  note: sql<string>`${values.note}`.as("note"),
  createdById: sql<string>`${values.memberId}`.as("created_by_id"),
  billId: sql<string>`${values.billId}`.as("bill_id"),
  paidDeletedBill: sql<boolean>`0`.as("paid_deleted_bill"),
  createdAt: now.as("created_at"),
  updatedAt: now.as("updated_at"),
});
