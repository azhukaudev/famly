import { createServerFn } from "@tanstack/react-start";
import { and, asc, desc, eq, gte, lte, sql } from "drizzle-orm";

import { db } from "#/db/index.ts";
import { category, spend } from "#/db/schema.ts";
import { findCurrentPeriod, findPeriod, todayUtc, totalsFor } from "#/features/periods/server";
import { idInput } from "#/lib/schemas.ts";
import { requireMember } from "#/features/auth/server";
import { periodBills, toPayTotal } from "#/features/bills/server";

export type Analytics = NonNullable<Awaited<ReturnType<typeof getAnalytics>>>;

/**
 * What a period's charts are drawn from: the given period, or the current one without an id or
 * when that period is gone. Null with no current period either.
 */
export const getAnalytics = createServerFn()
  .validator(idInput.optional())
  .handler(async ({ data }) => {
    const { family } = await requireMember();
    const today = todayUtc();
    const picked = data ? await findPeriod(family.id, data.id) : null;
    const period = picked ?? (await findCurrentPeriod(family.id, today));
    if (!period) {
      return null;
    }

    const inPeriod = and(
      eq(spend.familyId, family.id),
      gte(spend.date, period.startDate),
      lte(spend.date, period.endDate),
    );
    const spent = sql<number>`sum(${spend.amount})`;
    const [{ earned }, bills, days, categories] = await Promise.all([
      totalsFor(family.id, period.startDate, period.endDate),
      periodBills(family.id, period),
      db
        .select({
          date: spend.date,
          total: spent,
          // Without bills: they are one-off amounts, not a daily habit.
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
    return { period, today, earned, toPay: toPayTotal(bills), days, categories };
  });
