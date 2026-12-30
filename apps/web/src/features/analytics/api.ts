import { createServerFn } from "@tanstack/react-start";
import { asc, desc, eq, sql } from "drizzle-orm";

import { db } from "#/db/index.ts";
import { category, transaction } from "#/db/schema.ts";
import { requireMember } from "#/features/auth/server";
import { budgetBills, toPayTotal } from "#/features/bills/server";
import {
  findCurrentBudget,
  findBudget,
  todayUtc,
} from "#/features/budgets/server";
import { ofKind, totalsFor } from "#/features/transactions/server";
import { idInput } from "#/lib/schemas.ts";

export type Analytics = NonNullable<Awaited<ReturnType<typeof getAnalytics>>>;

/**
 * What a budget's charts are drawn from: the given budget, or the current one without an id or
 * when that budget is gone. Null with no current budget either.
 */
export const getAnalytics = createServerFn()
  .validator(idInput.optional())
  .handler(async ({ data }) => {
    const { household } = await requireMember();
    const today = todayUtc();
    const picked = data ? await findBudget(household.id, data.id) : null;
    const budget = picked ?? (await findCurrentBudget(household.id, today));

    if (!budget) {
      return null;
    }

    const inBudget = ofKind("spend", household.id, budget);

    const spent = sql<number>`sum(${transaction.amount})`;

    const [{ earned }, bills, days, categories] = await Promise.all([
      totalsFor(household.id, budget.startDate, budget.endDate),
      budgetBills(household.id, budget),
      db
        .select({
          date: transaction.date,
          total: spent,
          everyday: sql<number>`sum(case when ${transaction.billId} is null and not ${transaction.paidDeletedBill} then ${transaction.amount} else 0 end)`,
        })
        .from(transaction)
        .where(inBudget)
        .groupBy(transaction.date)
        .orderBy(asc(transaction.date)),
      db
        .select({
          id: category.id,
          name: category.name,
          color: category.color,
          icon: category.icon,
          spent,
        })
        .from(transaction)
        .leftJoin(category, eq(category.id, transaction.categoryId))
        .where(inBudget)
        .groupBy(transaction.categoryId)
        .orderBy(desc(spent), asc(category.name)),
    ]);

    return {
      today,
      earned,
      days,
      categories,
      budget,
      toPay: toPayTotal(bills),
    };
  });
