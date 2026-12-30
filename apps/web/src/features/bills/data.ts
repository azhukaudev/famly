import { and, asc, eq, gte, isNotNull, lte, sql } from "drizzle-orm";

import { db } from "#/db/index.ts";
import {
  bill,
  category,
  budget as budgetTable,
  budgetBill,
  transaction,
} from "#/db/schema.ts";

import { billsForBudget, toPayTotal } from "./bills.ts";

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

/** The bills of one of the household's budgets, with this budget's amounts and what was paid. */
export const budgetBills = async (
  householdId: string,
  budget: { id: string; startDate: string; endDate: string }
) => {
  const [bills, overrides, payments] = await Promise.all([
    householdBills(householdId),
    db
      .select({ billId: budgetBill.billId, amount: budgetBill.amount })
      .from(budgetBill)
      .where(eq(budgetBill.budgetId, budget.id)),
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
          gte(transaction.date, budget.startDate),
          lte(transaction.date, budget.endDate)
        )
      )
      .groupBy(transaction.billId),
  ]);

  return billsForBudget(bills, budget, overrides, payments);
};

/**
 * What the bills of each of the household's budgets still need, by budget id. Null for a budget
 * without bills. Three queries however many budgets there are.
 */
export const toPayByBudget = async (
  householdId: string,
  budgets: readonly { id: string; endDate: string }[]
) => {
  const [bills, overrides, payments] = await Promise.all([
    householdBills(householdId),
    db
      .select({
        budgetId: budgetBill.budgetId,
        billId: budgetBill.billId,
        amount: budgetBill.amount,
      })
      .from(budgetBill)
      .innerJoin(budgetTable, eq(budgetTable.id, budgetBill.budgetId))
      .where(eq(budgetTable.householdId, householdId)),
    db
      .select({
        budgetId: budgetTable.id,
        billId: sql<string>`${transaction.billId}`,
        total: sql<number>`sum(${transaction.amount})`,
      })
      .from(transaction)
      .innerJoin(
        budgetTable,
        and(
          eq(budgetTable.householdId, transaction.householdId),
          gte(transaction.date, budgetTable.startDate),
          lte(transaction.date, budgetTable.endDate)
        )
      )
      .where(
        and(
          eq(transaction.householdId, householdId),
          isNotNull(transaction.billId)
        )
      )
      .groupBy(budgetTable.id, transaction.billId),
  ]);

  return new Map(
    budgets.map((budget) => {
      const items = billsForBudget(
        bills,
        budget,
        overrides.filter((row) => row.budgetId === budget.id),
        payments.filter((row) => row.budgetId === budget.id)
      );

      return [budget.id, items.length > 0 ? toPayTotal(items) : null] as const;
    })
  );
};
