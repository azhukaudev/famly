import { and, asc, eq, gte, isNotNull, lte, sql } from "drizzle-orm";

import { db } from "#/db/index.ts";
import {
  bill,
  category,
  period as periodTable,
  periodBill,
  transaction,
} from "#/db/schema.ts";

import { billsForPeriod, toPayTotal } from "./bills.ts";

/** Every bill of the household, by name, with its category and the UTC day it was added. */
export const householdBills = (householdId: string) =>
  db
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
    .where(eq(bill.householdId, householdId))
    .orderBy(asc(bill.name));

/** The bills of one of the household's periods, with this period's amounts and what was paid. */
export const periodBills = async (
  householdId: string,
  period: { id: string; startDate: string; endDate: string }
) => {
  const [bills, overrides, payments] = await Promise.all([
    householdBills(householdId),
    db
      .select({ billId: periodBill.billId, amount: periodBill.amount })
      .from(periodBill)
      .where(eq(periodBill.periodId, period.id)),
    db
      .select({
        billId: sql<string>`${transaction.billId}`,
        total: sql<number>`sum(${transaction.amount})`,
      })
      .from(transaction)
      .where(
        and(
          eq(transaction.householdId, householdId),
          isNotNull(transaction.billId),
          gte(transaction.date, period.startDate),
          lte(transaction.date, period.endDate)
        )
      )
      .groupBy(transaction.billId),
  ]);

  return billsForPeriod(bills, period, overrides, payments);
};

/**
 * What the bills of each of the household's periods still need, by period id. Null for a period
 * without bills. Three queries however many periods there are.
 */
export const toPayByPeriod = async (
  householdId: string,
  periods: readonly { id: string; endDate: string }[]
) => {
  const [bills, overrides, payments] = await Promise.all([
    householdBills(householdId),
    db
      .select({
        periodId: periodBill.periodId,
        billId: periodBill.billId,
        amount: periodBill.amount,
      })
      .from(periodBill)
      .innerJoin(periodTable, eq(periodTable.id, periodBill.periodId))
      .where(eq(periodTable.householdId, householdId)),
    db
      .select({
        periodId: periodTable.id,
        billId: sql<string>`${transaction.billId}`,
        total: sql<number>`sum(${transaction.amount})`,
      })
      .from(transaction)
      .innerJoin(
        periodTable,
        and(
          eq(periodTable.householdId, transaction.householdId),
          gte(transaction.date, periodTable.startDate),
          lte(transaction.date, periodTable.endDate)
        )
      )
      .where(
        and(
          eq(transaction.householdId, householdId),
          isNotNull(transaction.billId)
        )
      )
      .groupBy(periodTable.id, transaction.billId),
  ]);

  return new Map(
    periods.map((period) => {
      const items = billsForPeriod(
        bills,
        period,
        overrides.filter((row) => row.periodId === period.id),
        payments.filter((row) => row.periodId === period.id)
      );

      return [period.id, items.length > 0 ? toPayTotal(items) : null] as const;
    })
  );
};
