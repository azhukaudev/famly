import { createServerFn } from "@tanstack/react-start";
import { and, asc, desc, eq, gte, lte, sql } from "drizzle-orm";

import { db } from "#/db/index.ts";
import { category, spend } from "#/db/schema.ts";
import { requireMember } from "#/features/auth/server";
import { periodBills, toPayTotal } from "#/features/bills/server";
import {
  findCurrentPeriod,
  findPeriod,
  todayUtc,
  totalsFor,
} from "#/features/periods/server";
import { idInput } from "#/lib/schemas.ts";

export type Analytics = NonNullable<Awaited<ReturnType<typeof getAnalytics>>>;

/**
 * What a period's charts are drawn from: the given period, or the current one without an id or
 * when that period is gone. Null with no current period either.
 */
export const getAnalytics = createServerFn()
  .validator(idInput.optional())
  .handler(async ({ data }) => {
    const { household } = await requireMember();
    const today = todayUtc();
    const picked = data ? await findPeriod(household.id, data.id) : null;
    const period = picked ?? (await findCurrentPeriod(household.id, today));

    if (!period) {
      return null;
    }

    const inPeriod = and(
      eq(spend.householdId, household.id),
      gte(spend.date, period.startDate),
      lte(spend.date, period.endDate)
    );

    const spent = sql<number>`sum(${spend.amount})`;

    const [{ earned }, bills, days, categories] = await Promise.all([
      totalsFor(household.id, period.startDate, period.endDate),
      periodBills(household.id, period),
      db
        .select({
          date: spend.date,
          total: spent,
          everyday: sql<number>`sum(case when ${spend.billId} is null and not ${spend.paidDeletedBill} then ${spend.amount} else 0 end)`,
        })
        .from(spend)
        .where(inPeriod)
        .groupBy(spend.date)
        .orderBy(asc(spend.date)),
      db
        .select({
          id: category.id,
          name: category.name,
          color: category.color,
          icon: category.icon,
          spent,
        })
        .from(spend)
        .leftJoin(category, eq(category.id, spend.categoryId))
        .where(inPeriod)
        .groupBy(spend.categoryId)
        .orderBy(desc(spent), asc(category.name)),
    ]);

    return {
      today,
      earned,
      days,
      categories,
      period,
      toPay: toPayTotal(bills),
    };
  });
