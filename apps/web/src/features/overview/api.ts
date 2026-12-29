import { createServerFn } from "@tanstack/react-start";
import { and, asc, eq, gte, lte, sql } from "drizzle-orm";

import { db } from "#/db/index.ts";
import { category, periodLimit, spend } from "#/db/schema.ts";
import { requireMember } from "#/features/auth/server";
import { periodBills, toPayTotal } from "#/features/bills/server";
import {
  findCurrentPeriod,
  todayUtc,
  totalsFor,
} from "#/features/periods/server";

import { heatmapStart } from "./heatmap.ts";

export type Budgets = NonNullable<Awaited<ReturnType<typeof getBudgets>>>;

/** The current period's spending for every category with a limit. Null with no current period. */
export const getBudgets = createServerFn().handler(async () => {
  const { household } = await requireMember();
  const period = await findCurrentPeriod(household.id);

  if (!period) {
    return null;
  }

  const items = await db
    .select({
      id: category.id,
      name: category.name,
      color: category.color,
      icon: category.icon,
      limit: periodLimit.amount,
      spent: sql<number>`coalesce(sum(${spend.amount}), 0)`,
    })
    .from(periodLimit)
    .innerJoin(category, eq(category.id, periodLimit.categoryId))
    .leftJoin(
      spend,
      and(
        eq(spend.categoryId, category.id),
        gte(spend.date, period.startDate),
        lte(spend.date, period.endDate)
      )
    )
    .where(
      and(
        eq(periodLimit.periodId, period.id),
        eq(category.householdId, household.id)
      )
    )
    .groupBy(category.id)
    .orderBy(asc(category.name));

  return {
    period,
    items: items.toSorted((a, b) => b.spent / b.limit - a.spent / a.limit),
  };
});

export type MonthSummary = NonNullable<
  Awaited<ReturnType<typeof getMonthSummary>>
>;

/**
 * Money in and out in the current period (Uncategorized included), and what its unpaid bills
 * still need. Null with no current period.
 */
export const getMonthSummary = createServerFn().handler(async () => {
  const { household } = await requireMember();
  const period = await findCurrentPeriod(household.id);

  if (!period) {
    return null;
  }

  const [totals, bills] = await Promise.all([
    totalsFor(household.id, period.startDate, period.endDate),
    periodBills(household.id, period),
  ]);

  return {
    period,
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
    .select({ date: spend.date, total: sql<number>`sum(${spend.amount})` })
    .from(spend)
    .where(
      and(
        eq(spend.householdId, household.id),
        gte(spend.date, heatmapStart(today)),
        lte(spend.date, today)
      )
    )
    .groupBy(spend.date);

  return { today, days };
});
