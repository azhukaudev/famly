import { and, eq, gte, lte, sql } from "drizzle-orm";

import { db } from "#/db/index.ts";
import { income, period, spend } from "#/db/schema.ts";

/** Workers run in UTC, so "today" is the UTC date. */
export const todayUtc = () => new Date().toISOString().slice(0, 10);

export const periodColumns = {
  id: period.id,
  name: period.name,
  startDate: period.startDate,
  endDate: period.endDate,
};

/** Money in and out between two dates, both inclusive. */
export const totalsFor = async (
  familyId: string,
  startDate: string,
  endDate: string
) => {
  const [[earned], [spent]] = await Promise.all([
    db
      .select({ total: sql<number>`coalesce(sum(${income.amount}), 0)` })
      .from(income)
      .where(
        and(
          eq(income.familyId, familyId),
          gte(income.date, startDate),
          lte(income.date, endDate)
        )
      ),
    db
      .select({ total: sql<number>`coalesce(sum(${spend.amount}), 0)` })
      .from(spend)
      .where(
        and(
          eq(spend.familyId, familyId),
          gte(spend.date, startDate),
          lte(spend.date, endDate)
        )
      ),
  ]);

  return { earned: earned?.total ?? 0, spent: spent?.total ?? 0 };
};

/** One of the family's periods, or null. */
export const findPeriod = async (familyId: string, id: string) => {
  const [row] = await db
    .select(periodColumns)
    .from(period)
    .where(and(eq(period.id, id), eq(period.familyId, familyId)))
    .limit(1);

  return row ?? null;
};

/** The family's period that contains today (or the given day), or null. */
export const findCurrentPeriod = async (
  familyId: string,
  today = todayUtc()
) => {
  const [row] = await db
    .select(periodColumns)
    .from(period)
    .where(
      and(
        eq(period.familyId, familyId),
        lte(period.startDate, today),
        gte(period.endDate, today)
      )
    )
    .limit(1);

  return row ?? null;
};
