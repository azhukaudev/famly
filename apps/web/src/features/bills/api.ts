import { createServerFn } from "@tanstack/react-start";
import { and, eq, gte, inArray, lte, sql } from "drizzle-orm";

import { chunk, rowsPerStatement } from "#/db/chunk.ts";
import { db } from "#/db/index.ts";
import {
  bill,
  category,
  household as householdTable,
  periodBill,
  transaction,
} from "#/db/schema.ts";
import { isUniqueViolation, requireMember } from "#/features/auth/server";
import {
  findCurrentPeriod,
  findPeriod,
  todayUtc,
} from "#/features/periods/server";
import { isForeignKeyViolation, UserError } from "#/lib/errors.ts";
import { idInput } from "#/lib/schemas.ts";

import { overridesToSave } from "./bills.ts";
import { householdBills, periodBills } from "./data.ts";
import { spendSelection } from "./pay.ts";
import { billInput, payBillInput, periodBillsInput } from "./schemas.ts";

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

/** Removes the bill from every period. Spends it logged stay. */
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

export type PeriodBillItem = NonNullable<
  Awaited<ReturnType<typeof getPeriodBills>>
>[number];

/** A period's bills with its own amounts and paid state. Null when it isn't this household's. */
export const getPeriodBills = createServerFn()
  .validator(idInput)
  .handler(async ({ data }) => {
    const { household } = await requireMember();
    const owned = await findPeriod(household.id, data.id);

    return owned ? await periodBills(household.id, owned) : null;
  });

/** Sets this period's amounts. Null goes back to the usual amount. */
export const savePeriodBills = createServerFn({ method: "POST" })
  .validator(periodBillsInput)
  .handler(async ({ data }) => {
    const { household } = await requireMember();
    const owned = await findPeriod(household.id, data.periodId);

    if (!owned) {
      throw new UserError("This period no longer exists.");
    }

    const rows = overridesToSave(
      await periodBills(household.id, owned),
      data.bills
    );

    const ids = rows.map((row) => row.billId);

    const kept = rows.flatMap((row) =>
      row.amount === null
        ? []
        : [{ periodId: owned.id, billId: row.billId, amount: row.amount }]
    );

    const [first, ...rest] = [
      ...chunk(ids, rowsPerStatement(1, 1)).map((group) =>
        db
          .delete(periodBill)
          .where(
            and(
              eq(periodBill.periodId, owned.id),
              inArray(periodBill.billId, group)
            )
          )
      ),
      ...chunk(kept, rowsPerStatement(3)).map((group) =>
        db.insert(periodBill).values(group)
      ),
    ];

    if (first !== undefined) {
      await db.batch([first, ...rest]);
    }
  });

export type CurrentBills = NonNullable<
  Awaited<ReturnType<typeof getCurrentBills>>
>;

/** The current period's bills. Null with no current period. */
export const getCurrentBills = createServerFn().handler(async () => {
  const { household } = await requireMember();
  const current = await findCurrentPeriod(household.id);

  return current ? await periodBills(household.id, current) : null;
});

/**
 * Logs a spend for what a bill of the current period still needs. Its spends dated inside the
 * period pay it. One guarded insert: it only runs while those spends add up to less than the
 * bill's amount, so a double click logs one spend, not two.
 */
export const payBill = createServerFn({ method: "POST" })
  .validator(payBillInput)
  .handler(async ({ data }) => {
    const { user: member, household } = await requireMember();
    const today = todayUtc();
    const current = await findCurrentPeriod(household.id, today);

    if (!current) {
      throw new UserError("There's no period for today.");
    }

    const items = await periodBills(household.id, current);
    const item = items.find((row) => row.id === data.billId);

    if (!item) {
      throw new UserError("This bill no longer exists.");
    }

    if (item.left === 0) {
      return;
    }

    const values = {
      spendId: crypto.randomUUID(),
      billId: item.id,
      categoryId: item.categoryId,
      amount: item.left,
      date: today,
      note: item.name,
      memberId: member.id,
    };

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
