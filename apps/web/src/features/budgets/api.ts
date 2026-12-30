import { createServerFn } from "@tanstack/react-start";
import { and, asc, desc, eq, gte, inArray, lte, ne, sql } from "drizzle-orm";
import type { z } from "zod";

import { chunk, rowsPerStatement } from "#/db/chunk.ts";
import { db } from "#/db/index.ts";
import { category, budget, budgetLimit, transaction } from "#/db/schema.ts";
import { requireMember } from "#/features/auth/server";
import { toPayByBudget } from "#/features/bills/server";
import { totalsFor } from "#/features/transactions/server";
import { isBudgetOverlap, UserError } from "#/lib/errors.ts";
import { idInput } from "#/lib/schemas.ts";
import type { TransactionKind } from "#/lib/transaction-kinds.ts";

import { budgetColumns, findBudget, todayUtc } from "./data.ts";
import { budgetDisplayName, suggestNextBudget } from "./dates.ts";
import { budgetInput, budgetLimitsInput } from "./schemas.ts";

const totalInBudget = (kind: TransactionKind, householdId: string) =>
  sql<number>`(select coalesce(sum(${transaction.amount}), 0) from ${transaction} where ${transaction.householdId} = ${householdId} and ${transaction.kind} = ${kind} and ${transaction.date} between ${budget.startDate} and ${budget.endDate})`;

export const listBudgets = createServerFn().handler(async () => {
  const { household } = await requireMember();
  const today = todayUtc();

  const rows = await db
    .select({
      ...budgetColumns,
      earned: totalInBudget("income", household.id),
      spent: totalInBudget("spend", household.id),
    })
    .from(budget)
    .where(eq(budget.householdId, household.id))
    .orderBy(desc(budget.startDate));

  const toPay = await toPayByBudget(household.id, rows);

  return rows.map((row) => ({
    ...row,
    toPay: toPay.get(row.id) ?? null,
    isCurrent: row.startDate <= today && today <= row.endDate,
  }));
});

export type BudgetDetail = NonNullable<Awaited<ReturnType<typeof getBudget>>>;

/** One budget with its totals and a row per category. Null when it isn't this household's. */
export const getBudget = createServerFn()
  .validator(idInput)
  .handler(async ({ data }) => {
    const { household } = await requireMember();

    const [row] = await db
      .select(budgetColumns)
      .from(budget)
      .where(and(eq(budget.id, data.id), eq(budget.householdId, household.id)))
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
          limit: budgetLimit.amount,
          spent: sql<number>`(select coalesce(sum(${transaction.amount}), 0) from ${transaction} where ${transaction.categoryId} = ${category.id} and ${transaction.date} between ${row.startDate} and ${row.endDate})`,
        })
        .from(category)
        .leftJoin(
          budgetLimit,
          and(
            eq(budgetLimit.categoryId, category.id),
            eq(budgetLimit.budgetId, row.id)
          )
        )
        .where(eq(category.householdId, household.id))
        .orderBy(asc(category.name)),
    ]);

    const today = todayUtc();

    return {
      budget: {
        ...row,
        ...totals,
        isCurrent: row.startDate <= today && today <= row.endDate,
      },
      categories,
    };
  });

/** Dates for the New budget dialog: right after the latest budget, or from today. */
export const suggestBudgetDates = createServerFn().handler(async () => {
  const { household } = await requireMember();

  const [latest] = await db
    .select({ endDate: sql<string>`max(${budget.endDate})` })
    .from(budget)
    .where(eq(budget.householdId, household.id));

  return suggestNextBudget(latest?.endDate ?? null, todayUtc());
});

const refuseOverlap = async (
  householdId: string,
  data: { id?: string; startDate: string; endDate: string }
) => {
  const [clash] = await db
    .select(budgetColumns)
    .from(budget)
    .where(
      and(
        eq(budget.householdId, householdId),
        lte(budget.startDate, data.endDate),
        gte(budget.endDate, data.startDate),
        data.id === undefined ? undefined : ne(budget.id, data.id)
      )
    )
    .limit(1);

  if (clash) {
    throw new UserError(`These dates overlap ${budgetDisplayName(clash)}.`);
  }
};

type BudgetInput = z.infer<typeof budgetInput>;

const JUST_CHANGED = "Your budgets just changed. Try again.";

const datesAfter = async (householdId: string, data: BudgetInput) => {
  if (data.id === undefined) {
    return data;
  }

  const saved = await findBudget(householdId, data.id);

  if (!saved) {
    throw new UserError("This budget no longer exists.");
  }

  return {
    id: data.id,
    startDate: data.startDate ?? saved.startDate,
    endDate: data.endDate ?? saved.endDate,
  };
};

const refuseDates = async (householdId: string, data: BudgetInput) => {
  const dates = await datesAfter(householdId, data);

  if (dates.endDate < dates.startDate) {
    throw new UserError("End can't be before start");
  }

  await refuseOverlap(householdId, dates);
};

/** Creates a budget, or changes only the given parts of the one with this id. */
export const saveBudget = createServerFn({ method: "POST" })
  .validator(budgetInput)
  .handler(async ({ data }) => {
    const { household } = await requireMember();
    const name = data.name === "" ? null : data.name;

    await refuseDates(household.id, data);

    try {
      if (data.id !== undefined) {
        const { id, startDate, endDate } = data;

        const updated = await db
          .update(budget)
          .set({ name, startDate, endDate, updatedAt: new Date() })
          .where(
            and(
              eq(budget.id, id),
              eq(budget.householdId, household.id),
              sql`${startDate ?? budget.startDate} <= ${endDate ?? budget.endDate}`
            )
          )
          .returning({ id: budget.id });

        if (updated.length === 0) {
          throw new UserError(JUST_CHANGED);
        }

        return { id };
      }

      const [source] = await db
        .select({ id: budget.id })
        .from(budget)
        .where(eq(budget.householdId, household.id))
        .orderBy(
          sql`case when ${budget.startDate} < ${data.startDate} then 0 else 1 end`,
          desc(budget.startDate)
        )
        .limit(1);

      const limits = source
        ? await db
            .select({
              categoryId: budgetLimit.categoryId,
              amount: budgetLimit.amount,
            })
            .from(budgetLimit)
            .where(eq(budgetLimit.budgetId, source.id))
        : [];

      const id = crypto.randomUUID();
      const rows = limits.map((limit) => ({ ...limit, budgetId: id }));
      await db.batch([
        db.insert(budget).values({
          id,
          name,
          householdId: household.id,
          startDate: data.startDate,
          endDate: data.endDate,
        }),
        ...chunk(rows, rowsPerStatement(3)).map((group) =>
          db.insert(budgetLimit).values(group)
        ),
      ]);

      return { id };
    } catch (error) {
      if (isBudgetOverlap(error)) {
        await refuseDates(household.id, data);
        throw new UserError(JUST_CHANGED, { cause: error });
      }

      throw error;
    }
  });

/** Removes the budget and its limits. Spends and incomes stay. */
export const deleteBudget = createServerFn({ method: "POST" })
  .validator(idInput)
  .handler(async ({ data }) => {
    const { household } = await requireMember();
    await db
      .delete(budget)
      .where(and(eq(budget.id, data.id), eq(budget.householdId, household.id)));
  });

/** Replaces the limits of the given categories. A null amount removes the limit. */
export const saveBudgetLimits = createServerFn({ method: "POST" })
  .validator(budgetLimitsInput)
  .handler(async ({ data }) => {
    const { household } = await requireMember();

    const [owned] = await db
      .select({ id: budget.id })
      .from(budget)
      .where(
        and(eq(budget.id, data.budgetId), eq(budget.householdId, household.id))
      )
      .limit(1);

    if (!owned) {
      throw new UserError("This budget no longer exists.");
    }

    const requested = new Map(
      data.limits.map((limit) => [limit.categoryId, limit.amount])
    );

    const householdCategories = await db
      .select({ id: category.id })
      .from(category)
      .where(eq(category.householdId, household.id));

    const known = new Set(householdCategories.map(({ id }) => id));

    const isMissing = data.limits.some(
      ({ categoryId, amount }) => amount !== null && !known.has(categoryId)
    );

    if (isMissing) {
      throw new UserError("A category no longer exists. Try again.");
    }

    const ids = [...known].filter((id) => requested.has(id));

    const rows = ids.flatMap((categoryId) => {
      const amount = requested.get(categoryId);

      return amount === null || amount === undefined
        ? []
        : [{ budgetId: owned.id, categoryId, amount }];
    });

    const [first, ...rest] = [
      ...chunk(ids, rowsPerStatement(1, 1)).map((group) =>
        db
          .delete(budgetLimit)
          .where(
            and(
              eq(budgetLimit.budgetId, owned.id),
              inArray(budgetLimit.categoryId, group)
            )
          )
      ),
      ...chunk(rows, rowsPerStatement(3)).map((group) =>
        db.insert(budgetLimit).values(group)
      ),
    ];

    if (first !== undefined) {
      await db.batch([first, ...rest]);
    }
  });
