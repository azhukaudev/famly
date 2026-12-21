import { createServerFn } from "@tanstack/react-start";
import { and, eq, gte, inArray, lte, sql } from "drizzle-orm";

import { chunk, rowsPerStatement } from "#/db/chunk.ts";
import { db } from "#/db/index.ts";
import { bill, category, family as familyTable, period, periodBill, spend } from "#/db/schema.ts";
import { isForeignKeyViolation, UserError } from "#/lib/errors.ts";
import { idInput } from "#/lib/schemas.ts";
import { isUniqueViolation, requireMember } from "#/features/auth/server";
import { findCurrentPeriod, todayUtc } from "#/features/periods/server";

import { overridesToSave } from "./bills.ts";
import { familyBills, periodBills } from "./data.ts";
import { spendSelection } from "./pay.ts";
import { billInput, payBillInput, periodBillsInput } from "./schemas.ts";

export type Bill = Awaited<ReturnType<typeof listBills>>[number];

export const listBills = createServerFn().handler(async () => {
  const { family } = await requireMember();
  return familyBills(family.id);
});

export const saveBill = createServerFn({ method: "POST" })
  .validator(billInput)
  .handler(async ({ data }) => {
    const { family } = await requireMember();

    if (data.categoryId) {
      const [owned] = await db
        .select({ id: category.id })
        .from(category)
        .where(and(eq(category.id, data.categoryId), eq(category.familyId, family.id)))
        .limit(1);
      if (!owned) {
        throw new UserError("This category no longer exists.");
      }
    }

    const values = { name: data.name, amount: data.amount, categoryId: data.categoryId };
    try {
      if (data.id) {
        const updated = await db
          .update(bill)
          .set(values)
          .where(and(eq(bill.id, data.id), eq(bill.familyId, family.id)))
          .returning({ id: bill.id });
        if (updated.length === 0) {
          throw new UserError("This bill no longer exists.");
        }
      } else {
        await db.insert(bill).values({ ...values, familyId: family.id });
      }
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new UserError(`A bill named "${data.name}" already exists.`, { cause: error });
      }
      throw error;
    }
  });

/** Removes the bill from every period. Spends it logged stay. */
export const deleteBill = createServerFn({ method: "POST" })
  .validator(idInput)
  .handler(async ({ data }) => {
    const { family } = await requireMember();
    await db.delete(bill).where(and(eq(bill.id, data.id), eq(bill.familyId, family.id)));
  });

/** One of the family's periods, or null. */
async function ownedPeriod(familyId: string, periodId: string) {
  const [row] = await db
    .select({ id: period.id, startDate: period.startDate, endDate: period.endDate })
    .from(period)
    .where(and(eq(period.id, periodId), eq(period.familyId, familyId)))
    .limit(1);
  return row ?? null;
}

export type PeriodBillItem = NonNullable<Awaited<ReturnType<typeof getPeriodBills>>>[number];

/** A period's bills with its own amounts and paid state. Null when it isn't this family's. */
export const getPeriodBills = createServerFn()
  .validator(idInput)
  .handler(async ({ data }) => {
    const { family } = await requireMember();
    const owned = await ownedPeriod(family.id, data.id);
    return owned ? periodBills(family.id, owned) : null;
  });

/** Sets this period's amounts. Null goes back to the usual amount. */
export const savePeriodBills = createServerFn({ method: "POST" })
  .validator(periodBillsInput)
  .handler(async ({ data }) => {
    const { family } = await requireMember();
    const owned = await ownedPeriod(family.id, data.periodId);
    if (!owned) {
      throw new UserError("This period no longer exists.");
    }
    const rows = overridesToSave(await periodBills(family.id, owned), data.bills);
    const ids = rows.map((row) => row.billId);
    const kept = rows.flatMap((row) =>
      row.amount === null ? [] : [{ periodId: owned.id, billId: row.billId, amount: row.amount }],
    );
    // Few statements, many rows each, so D1's per-request statement limit isn't reached.
    const [first, ...rest] = [
      ...chunk(ids, rowsPerStatement(1, 1)).map((group) =>
        db
          .delete(periodBill)
          .where(and(eq(periodBill.periodId, owned.id), inArray(periodBill.billId, group))),
      ),
      ...chunk(kept, rowsPerStatement(3)).map((group) => db.insert(periodBill).values(group)),
    ];
    if (first !== undefined) {
      await db.batch([first, ...rest]);
    }
  });

export type CurrentBills = NonNullable<Awaited<ReturnType<typeof getCurrentBills>>>;

/** The current period's bills. Null with no current period. */
export const getCurrentBills = createServerFn().handler(async () => {
  const { family } = await requireMember();
  const current = await findCurrentPeriod(family.id);
  return current ? periodBills(family.id, current) : null;
});

/**
 * Logs a spend for what a bill of the current period still needs. Its spends dated inside the
 * period pay it. One guarded insert: it only runs while those spends add up to less than the
 * bill's amount, so a double click logs one spend, not two.
 */
export const payBill = createServerFn({ method: "POST" })
  .validator(payBillInput)
  .handler(async ({ data }) => {
    const { user: member, family } = await requireMember();
    // One "today" for both the period and the spend's date, even across UTC midnight.
    const today = todayUtc();
    const current = await findCurrentPeriod(family.id, today);
    if (!current) {
      throw new UserError("There's no period for today.");
    }
    const item = (await periodBills(family.id, current)).find((row) => row.id === data.billId);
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
      .select({ total: sql<number>`coalesce(sum(${spend.amount}), 0)` })
      .from(spend)
      .where(
        and(
          eq(spend.familyId, family.id),
          eq(spend.billId, item.id),
          gte(spend.date, current.startDate),
          lte(spend.date, current.endDate),
        ),
      );
    try {
      await db.insert(spend).select(
        db
          .select(spendSelection(values))
          .from(familyTable)
          .where(and(eq(familyTable.id, family.id), sql`(${paidSoFar}) < ${item.amount}`)),
      );
    } catch (error) {
      // The bill or its category was deleted between reading and paying. Nothing was saved.
      if (isForeignKeyViolation(error)) {
        throw new UserError("This bill just changed. Try again.", { cause: error });
      }
      throw error;
    }
  });
