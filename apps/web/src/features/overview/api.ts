import { createServerFn } from "@tanstack/react-start";
import { and, asc, eq, gte, lte, sql } from "drizzle-orm";

import { db } from "#/db/index.ts";
import { category, budgetLimit, transaction } from "#/db/schema.ts";
import { requireMember } from "#/features/auth/server";
import { budgetBills, toPayTotal } from "#/features/bills/server";
import { findCurrentBudget, todayUtc } from "#/features/budgets/server";
import { ofKind, totalsFor } from "#/features/transactions/server";

import { heatmapStart } from "./heatmap.ts";

export type Limits = NonNullable<Awaited<ReturnType<typeof getLimits>>>;

/** The current budget's spending for every category with a limit. Null with no current budget. */
export const getLimits = createServerFn().handler(async () => {
  const { household } = await requireMember();
  const budget = await findCurrentBudget(household.id);

  if (!budget) {
    return null;
  }

  const items = await db
    .select({
      id: category.id,
      name: category.name,
      color: category.color,
      icon: category.icon,
      limit: budgetLimit.amount,
      spent: sql<number>`coalesce(sum(${transaction.amount}), 0)`,
    })
    .from(budgetLimit)
    .innerJoin(category, eq(category.id, budgetLimit.categoryId))
    .leftJoin(
      transaction,
      and(
        eq(transaction.categoryId, category.id),
        gte(transaction.date, budget.startDate),
        lte(transaction.date, budget.endDate)
      )
    )
    .where(
      and(
        eq(budgetLimit.budgetId, budget.id),
        eq(category.householdId, household.id)
      )
    )
    .groupBy(category.id)
    .orderBy(asc(category.name));

  return {
    budget,
    items: items.toSorted((a, b) => b.spent / b.limit - a.spent / a.limit),
  };
});

export type MonthSummary = NonNullable<
  Awaited<ReturnType<typeof getMonthSummary>>
>;

/**
 * Money in and out in the current budget (Uncategorized included), and what its unpaid bills
 * still need. Null with no current budget.
 */
export const getMonthSummary = createServerFn().handler(async () => {
  const { household } = await requireMember();
  const budget = await findCurrentBudget(household.id);

  if (!budget) {
    return null;
  }

  const [totals, bills] = await Promise.all([
    totalsFor(household.id, budget.startDate, budget.endDate),
    budgetBills(household.id, budget),
  ]);

  return {
    budget,
    ...totals,
    toPay: bills.length > 0 ? toPayTotal(bills) : null,
  };
});

export type SpendHeatmap = Awaited<ReturnType<typeof getSpendHeatmap>>;

/** Money spent per day over the heatmap's year, and the server's today it is laid out from. */
export const getSpendHeatmap = createServerFn().handler(async () => {
  const { household } = await requireMember();
  const today = todayUtc();

  const days = await db
    .select({
      date: transaction.date,
      total: sql<number>`sum(${transaction.amount})`,
    })
    .from(transaction)
    .where(
      ofKind("spend", household.id, {
        startDate: heatmapStart(today),
        endDate: today,
      })
    )
    .groupBy(transaction.date);

  return { today, days };
});
