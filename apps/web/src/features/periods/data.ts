import { and, eq, gte, lte } from "drizzle-orm";

import { db } from "#/db/index.ts";
import { period } from "#/db/schema.ts";

/** Workers run in UTC, so "today" is the UTC date. */
export const todayUtc = () => new Date().toISOString().slice(0, 10);

export const periodColumns = {
  id: period.id,
  name: period.name,
  startDate: period.startDate,
  endDate: period.endDate,
};

/** One of the household's periods, or null. */
export const findPeriod = async (householdId: string, id: string) => {
  const [row] = await db
    .select(periodColumns)
    .from(period)
    .where(and(eq(period.id, id), eq(period.householdId, householdId)))
    .limit(1);

  return row ?? null;
};

/** The household's period that contains today (or the given day), or null. */
export const findCurrentPeriod = async (
  householdId: string,
  today = todayUtc()
) => {
  const [row] = await db
    .select(periodColumns)
    .from(period)
    .where(
      and(
        eq(period.householdId, householdId),
        lte(period.startDate, today),
        gte(period.endDate, today)
      )
    )
    .limit(1);

  return row ?? null;
};
