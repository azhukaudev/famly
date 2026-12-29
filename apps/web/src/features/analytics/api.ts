import { createServerFn } from "@tanstack/react-start";
import { asc, desc, eq, sql } from "drizzle-orm";

import { db } from "#/db/index.ts";
import { category, transaction } from "#/db/schema.ts";
import { requireMember } from "#/features/auth/server";
import { periodBills, toPayTotal } from "#/features/bills/server";
import {
  findCurrentPeriod,
  findPeriod,
  todayUtc,
} from "#/features/periods/server";
import { ofKind, totalsFor } from "#/features/transactions/server";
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

    const inPeriod = ofKind("spend", household.id, period);

    const spent = sql<number>`sum(${transaction.amount})`;

    const [{ earned }, bills, days, categories] = await Promise.all([
      totalsFor(household.id, period.startDate, period.endDate),
      periodBills(household.id, period),
      db
        .select({
          date: transaction.date,
          total: spent,
          everyday: sql<number>`sum(case when ${transaction.billId} is null and not ${transaction.paidDeletedBill} then ${transaction.amount} else 0 end)`,
        })
        .from(transaction)
        .where(inPeriod)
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
        .where(inPeriod)
        .groupBy(transaction.categoryId)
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
