import { and, eq, gte, lte, sql } from "drizzle-orm";

import { db } from "#/db/index.ts";
import { transaction } from "#/db/schema.ts";
import type { TransactionKind } from "#/lib/transaction-kinds.ts";

/** The household's transactions of one kind between two dates, both inclusive. */
export const ofKind = (
  kind: TransactionKind,
  householdId: string,
  { startDate, endDate }: { startDate: string; endDate: string }
) =>
  and(
    eq(transaction.householdId, householdId),
    eq(transaction.kind, kind),
    gte(transaction.date, startDate),
    lte(transaction.date, endDate)
  );

/** Money in and out between two dates, both inclusive. */
export const totalsFor = async (
  householdId: string,
  startDate: string,
  endDate: string
) => {
  const totalOf = async (kind: TransactionKind) => {
    const [row] = await db
      .select({ total: sql<number | null>`sum(${transaction.amount})` })
      .from(transaction)
      .where(ofKind(kind, householdId, { startDate, endDate }));

    return row?.total ?? 0;
  };

  const [earned, spent] = await Promise.all([
    totalOf("income"),
    totalOf("spend"),
  ]);

  return { earned, spent };
};
