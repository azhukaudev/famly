import { createServerFn } from "@tanstack/react-start";
import { and, asc, desc, eq, gte, inArray, lte, ne, sql } from "drizzle-orm";
import type { z } from "zod";

import { db } from "#/db/index.ts";
import { category, income, period, periodLimit, spend } from "#/db/schema.ts";
import { chunk, rowsPerStatement } from "#/db/chunk.ts";
import { isPeriodOverlap, UserError } from "#/lib/errors.ts";
import { idInput } from "#/lib/schemas.ts";
import { requireMember } from "#/features/auth/server";
import { toPayByPeriod } from "#/features/bills/server";

import { periodDisplayName, suggestNextPeriod } from "./dates.ts";
import { periodInput, periodLimitsInput } from "./schemas.ts";
import { periodColumns, todayUtc, totalsFor } from "./data.ts";

// Drizzle drops table names from columns in single-table selects, so a subquery has to name
// the outer period's columns itself (or "family_id" would match the inner table's).
const outer = (column: "start_date" | "end_date") => sql.raw(`"period"."${column}"`);

export const listPeriods = createServerFn().handler(async () => {
  const { family } = await requireMember();
  const today = todayUtc();
  const rows = await db
    .select({
      ...periodColumns,
      earned: sql<number>`(select coalesce(sum(${income.amount}), 0) from ${income} where ${income.familyId} = ${family.id} and ${income.date} between ${outer("start_date")} and ${outer("end_date")})`,
      spent: sql<number>`(select coalesce(sum(${spend.amount}), 0) from ${spend} where ${spend.familyId} = ${family.id} and ${spend.date} between ${outer("start_date")} and ${outer("end_date")})`,
    })
    .from(period)
    .where(eq(period.familyId, family.id))
    .orderBy(desc(period.startDate));
  const toPay = await toPayByPeriod(family.id, rows);
  return rows.map((row) => ({
    ...row,
    // Null without bills, as in the Overview summary.
    toPay: toPay.get(row.id) ?? null,
    isCurrent: row.startDate <= today && today <= row.endDate,
  }));
});

export type PeriodDetail = NonNullable<Awaited<ReturnType<typeof getPeriod>>>;

/** One period with its totals and a row per category. Null when it isn't this family's. */
export const getPeriod = createServerFn()
  .validator(idInput)
  .handler(async ({ data }) => {
    const { family } = await requireMember();
    const [row] = await db
      .select(periodColumns)
      .from(period)
      .where(and(eq(period.id, data.id), eq(period.familyId, family.id)))
      .limit(1);
    if (!row) {
      return null;
    }

    const [totals, categories] = await Promise.all([
      totalsFor(family.id, row.startDate, row.endDate),
      db
        .select({
          id: category.id,
          name: category.name,
          color: category.color,
          icon: category.icon,
          limit: periodLimit.amount,
          spent: sql<number>`(select coalesce(sum(${spend.amount}), 0) from ${spend} where ${spend.categoryId} = ${category.id} and ${spend.date} between ${row.startDate} and ${row.endDate})`,
        })
        .from(category)
        .leftJoin(
          periodLimit,
          and(eq(periodLimit.categoryId, category.id), eq(periodLimit.periodId, row.id)),
        )
        .where(eq(category.familyId, family.id))
        .orderBy(asc(category.name)),
    ]);

    const today = todayUtc();
    return {
      period: { ...row, ...totals, isCurrent: row.startDate <= today && today <= row.endDate },
      categories,
    };
  });

/** Dates for the New period dialog: right after the latest period, or from today. */
export const suggestPeriodDates = createServerFn().handler(async () => {
  const { family } = await requireMember();
  const [latest] = await db
    .select({ endDate: sql<string>`max(${period.endDate})` })
    .from(period)
    .where(eq(period.familyId, family.id));
  return suggestNextPeriod(latest?.endDate ?? null, todayUtc());
});

/** Fails with the name of a period that shares a day with these dates. */
async function refuseOverlap(familyId: string, data: z.infer<typeof periodInput>) {
  // Inclusive dates: touching periods (Jan 14 / Jan 15) don't overlap.
  const [clash] = await db
    .select(periodColumns)
    .from(period)
    .where(
      and(
        eq(period.familyId, familyId),
        lte(period.startDate, data.endDate),
        gte(period.endDate, data.startDate),
        data.id ? ne(period.id, data.id) : undefined,
      ),
    )
    .limit(1);
  if (clash) {
    throw new UserError(`These dates overlap ${periodDisplayName(clash)}.`);
  }
}

export const savePeriod = createServerFn({ method: "POST" })
  .validator(periodInput)
  .handler(async ({ data }) => {
    const { family } = await requireMember();
    const values = {
      name: data.name || null,
      startDate: data.startDate,
      endDate: data.endDate,
    };

    await refuseOverlap(family.id, data);

    try {
      if (data.id) {
        const updated = await db
          .update(period)
          .set(values)
          .where(and(eq(period.id, data.id), eq(period.familyId, family.id)))
          .returning({ id: period.id });
        if (updated.length === 0) {
          throw new UserError("This period no longer exists.");
        }
        return { id: data.id };
      }

      // Copy limits from the period starting most recently before this one, else the latest.
      const [source] = await db
        .select({ id: period.id })
        .from(period)
        .where(eq(period.familyId, family.id))
        .orderBy(
          sql`case when ${period.startDate} < ${data.startDate} then 0 else 1 end`,
          desc(period.startDate),
        )
        .limit(1);
      const limits = source
        ? await db
            .select({ categoryId: periodLimit.categoryId, amount: periodLimit.amount })
            .from(periodLimit)
            .where(eq(periodLimit.periodId, source.id))
        : [];

      const id = crypto.randomUUID();
      const rows = limits.map((limit) => ({ ...limit, periodId: id }));
      // D1 has no interactive transactions; a batch runs all statements or none.
      await db.batch([
        db.insert(period).values({ ...values, id, familyId: family.id }),
        ...chunk(rows, rowsPerStatement(3)).map((group) => db.insert(periodLimit).values(group)),
      ]);
      return { id };
    } catch (error) {
      // Someone else saved a period between the check and the save. Nothing was saved.
      if (isPeriodOverlap(error)) {
        await refuseOverlap(family.id, data);
        throw new UserError("Your periods just changed. Try again.", { cause: error });
      }
      throw error;
    }
  });

/** Removes the period and its limits. Spends and incomes stay. */
export const deletePeriod = createServerFn({ method: "POST" })
  .validator(idInput)
  .handler(async ({ data }) => {
    const { family } = await requireMember();
    await db.delete(period).where(and(eq(period.id, data.id), eq(period.familyId, family.id)));
  });

/** Replaces the limits of the given categories. A null amount removes the limit. */
export const savePeriodLimits = createServerFn({ method: "POST" })
  .validator(periodLimitsInput)
  .handler(async ({ data }) => {
    const { family } = await requireMember();
    const [owned] = await db
      .select({ id: period.id })
      .from(period)
      .where(and(eq(period.id, data.periodId), eq(period.familyId, family.id)))
      .limit(1);
    if (!owned) {
      throw new UserError("This period no longer exists.");
    }

    // One amount per category; the last one wins.
    const requested = new Map(data.limits.map((limit) => [limit.categoryId, limit.amount]));
    // Only this family's categories can get limits.
    const familyCategories = await db
      .select({ id: category.id })
      .from(category)
      .where(eq(category.familyId, family.id));
    const ids = familyCategories.map((row) => row.id).filter((id) => requested.has(id));
    const rows = ids.flatMap((categoryId) => {
      const amount = requested.get(categoryId);
      return amount === null || amount === undefined
        ? []
        : [{ periodId: owned.id, categoryId, amount }];
    });

    const [first, ...rest] = [
      ...chunk(ids, rowsPerStatement(1, 1)).map((group) =>
        db
          .delete(periodLimit)
          .where(and(eq(periodLimit.periodId, owned.id), inArray(periodLimit.categoryId, group))),
      ),
      ...chunk(rows, rowsPerStatement(3)).map((group) => db.insert(periodLimit).values(group)),
    ];
    if (first !== undefined) {
      await db.batch([first, ...rest]);
    }
  });
