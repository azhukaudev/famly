import { createServerFn } from "@tanstack/react-start";
import { and, eq, gte, inArray, lte, sql } from "drizzle-orm";

import { chunk, rowsPerStatement } from "#/db/chunk.ts";
import { db } from "#/db/index.ts";
import {
  bill,
  category,
  household as householdTable,
  budgetBill,
  transaction,
} from "#/db/schema.ts";
import { isUniqueViolation, requireMember } from "#/features/auth/server";
import {
  findCurrentBudget,
  findBudget,
  todayUtc,
} from "#/features/budgets/server";
import { isForeignKeyViolation, UserError } from "#/lib/errors.ts";
import { idInput } from "#/lib/schemas.ts";

import { overridesToSave } from "./bills.ts";
import { householdBills, budgetBills } from "./data.ts";
import { spendSelection } from "./pay.ts";
import { billInput, payBillInput, budgetBillsInput } from "./schemas.ts";

export type Bill = Awaited<ReturnType<typeof listBills>>[number];

export const listBills = createServerFn().handler(async () => {
  const { household } = await requireMember();

  return await householdBills(household.id);
});

export const saveBill = createServerFn({ method: "POST" })
  .validator(billInput)
  .handler(async ({ data }) => {
    const { household } = await requireMember();

    if (data.categoryId !== null) {
      const [owned] = await db
        .select({ id: category.id })
        .from(category)
        .where(
          and(
            eq(category.id, data.categoryId),
            eq(category.householdId, household.id)
          )
        )
        .limit(1);

      if (!owned) {
        throw new UserError("This category no longer exists.");
      }
    }

    const values = {
      name: data.name,
      amount: data.amount,
      categoryId: data.categoryId,
    };

    try {
      if (data.id === undefined) {
        await db.insert(bill).values({ ...values, householdId: household.id });
      } else {
        const updated = await db
          .update(bill)
          .set(values)
          .where(and(eq(bill.id, data.id), eq(bill.householdId, household.id)))
          .returning({ id: bill.id });

        if (updated.length === 0) {
          throw new UserError("This bill no longer exists.");
        }
      }
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new UserError(`A bill named "${data.name}" already exists.`, {
          cause: error,
        });
      }

      throw error;
    }
  });

/** Removes the bill from every budget. Spends it logged stay. */
export const deleteBill = createServerFn({ method: "POST" })
  .validator(idInput)
  .handler(async ({ data }) => {
    const { household } = await requireMember();
    await db.batch([
      db
        .update(transaction)
        .set({ paidDeletedBill: true })
        .where(
          and(
            eq(transaction.billId, data.id),
            eq(transaction.householdId, household.id)
          )
        ),
      db
        .delete(bill)
        .where(and(eq(bill.id, data.id), eq(bill.householdId, household.id))),
    ]);
  });

export type BudgetBillItem = NonNullable<
  Awaited<ReturnType<typeof getBudgetBills>>
>[number];

/** A budget's bills with its own amounts and paid state. Null when it isn't this household's. */
export const getBudgetBills = createServerFn()
  .validator(idInput)
  .handler(async ({ data }) => {
    const { household } = await requireMember();
    const owned = await findBudget(household.id, data.id);

    return owned ? await budgetBills(household.id, owned) : null;
  });

/** Sets this budget's amounts. Null goes back to the usual amount. */
export const saveBudgetBills = createServerFn({ method: "POST" })
  .validator(budgetBillsInput)
  .handler(async ({ data }) => {
    const { household } = await requireMember();
    const owned = await findBudget(household.id, data.budgetId);

    if (!owned) {
      throw new UserError("This budget no longer exists.");
    }

    const rows = overridesToSave(
      await budgetBills(household.id, owned),
      data.bills
    );

    const ids = rows.map((row) => row.billId);
    const known = new Set(ids);

    const isMissing = data.bills.some(
      ({ billId, amount }) => amount !== null && !known.has(billId)
    );

    if (isMissing) {
      throw new UserError("A bill no longer exists. Try again.");
    }

    const kept = rows.flatMap((row) =>
      row.amount === null
        ? []
        : [{ budgetId: owned.id, billId: row.billId, amount: row.amount }]
    );

    const [first, ...rest] = [
      ...chunk(ids, rowsPerStatement(1, 1)).map((group) =>
        db
          .delete(budgetBill)
          .where(
            and(
              eq(budgetBill.budgetId, owned.id),
              inArray(budgetBill.billId, group)
            )
          )
      ),
      ...chunk(kept, rowsPerStatement(3)).map((group) =>
        db.insert(budgetBill).values(group)
      ),
    ];

    if (first !== undefined) {
      await db.batch([first, ...rest]);
    }
  });

export type CurrentBills = NonNullable<
  Awaited<ReturnType<typeof getCurrentBills>>
>;

/** The current budget's bills. Null with no current budget. */
export const getCurrentBills = createServerFn().handler(async () => {
  const { household } = await requireMember();
  const current = await findCurrentBudget(household.id);

  return current ? await budgetBills(household.id, current) : null;
});

/**
 * Logs a spend for what a bill of the current budget still needs. Its spends dated inside the
 * budget pay it. One guarded insert: it only runs while those spends add up to less than the
 * bill's amount, so a double click logs one spend, not two.
 */
export const payBill = createServerFn({ method: "POST" })
  .validator(payBillInput)
  .handler(async ({ data }) => {
    const { user: member, household } = await requireMember();
    const today = todayUtc();
    const current = await findCurrentBudget(household.id, today);

    if (!current) {
      throw new UserError("There's no budget for today.");
    }

    const items = await budgetBills(household.id, current);
    const item = items.find((row) => row.id === data.billId);

    if (!item) {
      throw new UserError("This bill no longer exists.");
    }

    if (item.left === 0) {
      return;
    }

    const paidSoFar = db
      .select({ total: sql<number>`coalesce(sum(${transaction.amount}), 0)` })
      .from(transaction)
      .where(
        and(
          eq(transaction.householdId, household.id),
          eq(transaction.billId, item.id),
          gte(transaction.date, current.startDate),
          lte(transaction.date, current.endDate)
        )
      );

    const values = {
      spendId: crypto.randomUUID(),
      billId: item.id,
      categoryId: item.categoryId,
      amount: sql`${item.amount} - (${paidSoFar})`,
      date: today,
      note: item.name,
      memberId: member.id,
    };

    try {
      await db.insert(transaction).select(
        db
          .select(spendSelection(values))
          .from(householdTable)
          .where(
            and(
              eq(householdTable.id, household.id),
              sql`(${paidSoFar}) < ${item.amount}`
            )
          )
      );
    } catch (error) {
      if (isForeignKeyViolation(error)) {
        throw new UserError("This bill just changed. Try again.", {
          cause: error,
        });
      }

      throw error;
    }
  });
