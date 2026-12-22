import { and, asc, eq, gte, isNotNull, lte, sql } from "drizzle-orm";

import { db } from "#/db/index.ts";
import { bill, category, period as periodTable, periodBill, spend } from "#/db/schema.ts";

import { billsForPeriod, toPayTotal } from "./bills.ts";

// Server-only helpers. Call them from inside server function handlers.

/** Every bill of the family, by name, with its category and the UTC day it was added. */
export function familyBills(familyId: string) {
  return db
    .select({
      id: bill.id,
      name: bill.name,
      amount: bill.amount,
      categoryId: bill.categoryId,
      categoryName: category.name,
      categoryColor: category.color,
      categoryIcon: category.icon,
      createdDate: sql<string>`date(${bill.createdAt} / 1000, 'unixepoch')`,
    })
    .from(bill)
    .leftJoin(category, eq(category.id, bill.categoryId))
    .where(eq(bill.familyId, familyId))
    .orderBy(asc(bill.name));
}

export type PeriodBill = Awaited<ReturnType<typeof periodBills>>[number];

/** The bills of one of the family's periods, with this period's amounts and what was paid. */
export async function periodBills(
  familyId: string,
  period: { id: string; startDate: string; endDate: string },
) {
  const [bills, overrides, payments] = await Promise.all([
    familyBills(familyId),
    db
      .select({ billId: periodBill.billId, amount: periodBill.amount })
      .from(periodBill)
      .where(eq(periodBill.periodId, period.id)),
    db
      .select({ billId: sql<string>`${spend.billId}`, total: sql<number>`sum(${spend.amount})` })
      .from(spend)
      .where(
        and(
          eq(spend.familyId, familyId),
          isNotNull(spend.billId),
          gte(spend.date, period.startDate),
          lte(spend.date, period.endDate),
        ),
      )
      .groupBy(spend.billId),
  ]);
  return billsForPeriod(bills, period, overrides, payments);
}

/**
 * What the bills of each of the family's periods still need, by period id. Null for a period
 * without bills. Three queries however many periods there are.
 */
export async function toPayByPeriod(
  familyId: string,
  periods: ReadonlyArray<{ id: string; endDate: string }>,
) {
  const [bills, overrides, payments] = await Promise.all([
    familyBills(familyId),
    db
      .select({
        periodId: periodBill.periodId,
        billId: periodBill.billId,
        amount: periodBill.amount,
      })
      .from(periodBill)
      .innerJoin(periodTable, eq(periodTable.id, periodBill.periodId))
      .where(eq(periodTable.familyId, familyId)),
    db
      .select({
        periodId: periodTable.id,
        billId: sql<string>`${spend.billId}`,
        total: sql<number>`sum(${spend.amount})`,
      })
      .from(spend)
      .innerJoin(
        periodTable,
        and(
          eq(periodTable.familyId, spend.familyId),
          gte(spend.date, periodTable.startDate),
          lte(spend.date, periodTable.endDate),
        ),
      )
      .where(and(eq(spend.familyId, familyId), isNotNull(spend.billId)))
      .groupBy(periodTable.id, spend.billId),
  ]);
  return new Map(
    periods.map((period) => {
      const items = billsForPeriod(
        bills,
        period,
        overrides.filter((row) => row.periodId === period.id),
        payments.filter((row) => row.periodId === period.id),
      );
      return [period.id, items.length > 0 ? toPayTotal(items) : null] as const;
    }),
  );
}
