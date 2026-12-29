import { createServerFn } from "@tanstack/react-start";
import { and, asc, desc, eq, gte, inArray, lte, ne, sql } from "drizzle-orm";
import type { z } from "zod";

import { chunk, rowsPerStatement } from "#/db/chunk.ts";
import { db } from "#/db/index.ts";
import { category, period, periodLimit, transaction } from "#/db/schema.ts";
import { requireMember } from "#/features/auth/server";
import { toPayByPeriod } from "#/features/bills/server";
import { totalsFor } from "#/features/transactions/server";
import { isPeriodOverlap, UserError } from "#/lib/errors.ts";
import { idInput } from "#/lib/schemas.ts";
import type { TransactionKind } from "#/lib/transaction-kinds.ts";

import { periodColumns, todayUtc } from "./data.ts";
import { periodDisplayName, suggestNextPeriod } from "./dates.ts";
import { periodInput, periodLimitsInput } from "./schemas.ts";

const totalInPeriod = (kind: TransactionKind, householdId: string) =>
  sql<number>`(select coalesce(sum(${transaction.amount}), 0) from ${transaction} where ${transaction.householdId} = ${householdId} and ${transaction.kind} = ${kind} and ${transaction.date} between ${period.startDate} and ${period.endDate})`;

export const listPeriods = createServerFn().handler(async () => {
  const { household } = await requireMember();
  const today = todayUtc();

  const rows = await db
    .select({
      ...periodColumns,
      earned: totalInPeriod("income", household.id),
      spent: totalInPeriod("spend", household.id),
    })
    .from(period)
    .where(eq(period.householdId, household.id))
    .orderBy(desc(period.startDate));

  const toPay = await toPayByPeriod(household.id, rows);

  return rows.map((row) => ({
    ...row,
    toPay: toPay.get(row.id) ?? null,
    isCurrent: row.startDate <= today && today <= row.endDate,
  }));
});

export type PeriodDetail = NonNullable<Awaited<ReturnType<typeof getPeriod>>>;

/** One period with its totals and a row per category. Null when it isn't this household's. */
export const getPeriod = createServerFn()
  .validator(idInput)
  .handler(async ({ data }) => {
    const { household } = await requireMember();

    const [row] = await db
      .select(periodColumns)
      .from(period)
      .where(and(eq(period.id, data.id), eq(period.householdId, household.id)))
      .limit(1);

    if (!row) {
      return null;
    }

    const [totals, categories] = await Promise.all([
      totalsFor(household.id, row.startDate, row.endDate),
      db
        .select({
          id: category.id,
          name: category.name,
          color: category.color,
          icon: category.icon,
          limit: periodLimit.amount,
          spent: sql<number>`(select coalesce(sum(${transaction.amount}), 0) from ${transaction} where ${transaction.categoryId} = ${category.id} and ${transaction.date} between ${row.startDate} and ${row.endDate})`,
        })
        .from(category)
        .leftJoin(
          periodLimit,
          and(
            eq(periodLimit.categoryId, category.id),
            eq(periodLimit.periodId, row.id)
          )
        )
        .where(eq(category.householdId, household.id))
        .orderBy(asc(category.name)),
    ]);

    const today = todayUtc();

    return {
      period: {
        ...row,
        ...totals,
        isCurrent: row.startDate <= today && today <= row.endDate,
      },
      categories,
    };
  });

/** Dates for the New period dialog: right after the latest period, or from today. */
export const suggestPeriodDates = createServerFn().handler(async () => {
  const { household } = await requireMember();

  const [latest] = await db
    .select({ endDate: sql<string>`max(${period.endDate})` })
    .from(period)
    .where(eq(period.householdId, household.id));

  return suggestNextPeriod(latest?.endDate ?? null, todayUtc());
});

const refuseOverlap = async (
  householdId: string,
  data: z.infer<typeof periodInput>
) => {
  const [clash] = await db
    .select(periodColumns)
    .from(period)
    .where(
      and(
        eq(period.householdId, householdId),
        lte(period.startDate, data.endDate),
        gte(period.endDate, data.startDate),
        data.id === undefined ? undefined : ne(period.id, data.id)
      )
    )
    .limit(1);

  if (clash) {
    throw new UserError(`These dates overlap ${periodDisplayName(clash)}.`);
  }
};

export const savePeriod = createServerFn({ method: "POST" })
  .validator(periodInput)
  .handler(async ({ data }) => {
    const { household } = await requireMember();

    const values = {
      name: data.name === "" ? null : data.name,
      startDate: data.startDate,
      endDate: data.endDate,
    };

    await refuseOverlap(household.id, data);

    try {
      if (data.id !== undefined) {
        const updated = await db
          .update(period)
          .set(values)
          .where(
            and(eq(period.id, data.id), eq(period.householdId, household.id))
          )
          .returning({ id: period.id });

        if (updated.length === 0) {
          throw new UserError("This period no longer exists.");
        }

        return { id: data.id };
      }

      const [source] = await db
        .select({ id: period.id })
        .from(period)
        .where(eq(period.householdId, household.id))
        .orderBy(
          sql`case when ${period.startDate} < ${data.startDate} then 0 else 1 end`,
          desc(period.startDate)
        )
        .limit(1);

      const limits = source
        ? await db
            .select({
              categoryId: periodLimit.categoryId,
              amount: periodLimit.amount,
            })
            .from(periodLimit)
            .where(eq(periodLimit.periodId, source.id))
        : [];

      const id = crypto.randomUUID();
      const rows = limits.map((limit) => ({ ...limit, periodId: id }));
      await db.batch([
        db.insert(period).values({ ...values, id, householdId: household.id }),
        ...chunk(rows, rowsPerStatement(3)).map((group) =>
          db.insert(periodLimit).values(group)
        ),
      ]);

      return { id };
    } catch (error) {
      if (isPeriodOverlap(error)) {
        await refuseOverlap(household.id, data);
        throw new UserError("Your periods just changed. Try again.", {
          cause: error,
        });
      }

      throw error;
    }
  });

/** Removes the period and its limits. Spends and incomes stay. */
export const deletePeriod = createServerFn({ method: "POST" })
  .validator(idInput)
  .handler(async ({ data }) => {
    const { household } = await requireMember();
    await db
      .delete(period)
      .where(and(eq(period.id, data.id), eq(period.householdId, household.id)));
  });

/** Replaces the limits of the given categories. A null amount removes the limit. */
export const savePeriodLimits = createServerFn({ method: "POST" })
  .validator(periodLimitsInput)
  .handler(async ({ data }) => {
    const { household } = await requireMember();

    const [owned] = await db
      .select({ id: period.id })
      .from(period)
      .where(
        and(eq(period.id, data.periodId), eq(period.householdId, household.id))
      )
      .limit(1);

    if (!owned) {
      throw new UserError("This period no longer exists.");
    }

    const requested = new Map(
      data.limits.map((limit) => [limit.categoryId, limit.amount])
    );

    const householdCategories = await db
      .select({ id: category.id })
      .from(category)
      .where(eq(category.householdId, household.id));

    const ids = householdCategories.flatMap(({ id }) =>
      requested.has(id) ? [id] : []
    );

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
          .where(
            and(
              eq(periodLimit.periodId, owned.id),
              inArray(periodLimit.categoryId, group)
            )
          )
      ),
      ...chunk(rows, rowsPerStatement(3)).map((group) =>
        db.insert(periodLimit).values(group)
      ),
    ];

    if (first !== undefined) {
      await db.batch([first, ...rest]);
    }
  });
