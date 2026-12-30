import { and, eq, gte, lte } from "drizzle-orm";

import { db } from "#/db/index.ts";
import { budget } from "#/db/schema.ts";

/** Workers run in UTC, so "today" is the UTC date. */
export const todayUtc = () => new Date().toISOString().slice(0, 10);

export const budgetColumns = {
  id: budget.id,
  name: budget.name,
  startDate: budget.startDate,
  endDate: budget.endDate,
};

/** One of the household's budgets, or null. */
export const findBudget = async (householdId: string, id: string) => {
  const [row] = await db
    .select(budgetColumns)
    .from(budget)
    .where(and(eq(budget.id, id), eq(budget.householdId, householdId)))
    .limit(1);

  return row ?? null;
};

/** The household's budget that contains today (or the given day), or null. */
export const findCurrentBudget = async (
  householdId: string,
  today = todayUtc()
) => {
  const [row] = await db
    .select(budgetColumns)
    .from(budget)
    .where(
      and(
        eq(budget.householdId, householdId),
        lte(budget.startDate, today),
        gte(budget.endDate, today)
      )
    )
    .limit(1);

  return row ?? null;
};
