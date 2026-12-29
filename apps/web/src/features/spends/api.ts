import { createServerFn } from "@tanstack/react-start";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { user } from "#/db/auth-schema.ts";
import { db } from "#/db/index.ts";
import {
  isAfter,
  newestFirst,
  PAGE_LIMIT,
  pageInput,
  toPage,
} from "#/db/pages.ts";
import { bill, category, spend } from "#/db/schema.ts";
import { requireMember } from "#/features/auth/server";
import { isForeignKeyViolation, UserError } from "#/lib/errors.ts";
import { idInput } from "#/lib/schemas.ts";

import { spendInput } from "./schemas.ts";

export type Spend = Awaited<ReturnType<typeof listSpends>>["rows"][number];

/** One page of the household's spends, or of one day's. */
export const listSpends = createServerFn()
  .validator(pageInput.extend({ date: z.iso.date().optional() }))
  .handler(async ({ data }) => {
    const { household } = await requireMember();

    const found = await db
      .select({
        id: spend.id,
        amount: spend.amount,
        date: spend.date,
        createdAt: spend.createdAt,
        note: spend.note,
        categoryId: spend.categoryId,
        billId: spend.billId,
        categoryName: category.name,
        categoryColor: category.color,
        categoryIcon: category.icon,
        addedBy: user.name,
        addedByIcon: user.icon,
        addedByColor: user.color,
      })
      .from(spend)
      .leftJoin(category, eq(category.id, spend.categoryId))
      .leftJoin(user, eq(user.id, spend.createdById))
      .where(
        and(
          eq(spend.householdId, household.id),
          data.date === undefined ? undefined : eq(spend.date, data.date),
          isAfter(spend, data.after)
        )
      )
      .orderBy(...newestFirst(spend))
      .limit(PAGE_LIMIT);

    return toPage(found);
  });

export const saveSpend = createServerFn({ method: "POST" })
  .validator(spendInput)
  .handler(async ({ data }) => {
    const { user: member, household } = await requireMember();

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

    const paidBillId = data.billId ?? null;

    if (paidBillId !== null) {
      const [owned] = await db
        .select({ id: bill.id })
        .from(bill)
        .where(and(eq(bill.id, paidBillId), eq(bill.householdId, household.id)))
        .limit(1);

      if (!owned) {
        throw new UserError("This bill no longer exists.");
      }
    }

    const values = {
      amount: data.amount,
      categoryId: data.categoryId,
      billId: data.billId,
      paidDeletedBill: paidBillId === null ? undefined : false,
      date: data.date,
      note: data.note === "" ? null : data.note,
    };

    try {
      if (data.id === undefined) {
        await db.insert(spend).values({
          ...values,
          householdId: household.id,
          createdById: member.id,
        });
      } else {
        const updated = await db
          .update(spend)
          .set(values)
          .where(
            and(eq(spend.id, data.id), eq(spend.householdId, household.id))
          )
          .returning({ id: spend.id });

        if (updated.length === 0) {
          throw new UserError("This spend no longer exists.");
        }
      }
    } catch (error) {
      if (isForeignKeyViolation(error)) {
        throw new UserError("This bill or category just changed. Try again.", {
          cause: error,
        });
      }

      throw error;
    }
  });

export const deleteSpend = createServerFn({ method: "POST" })
  .validator(idInput)
  .handler(async ({ data }) => {
    const { household } = await requireMember();
    await db
      .delete(spend)
      .where(and(eq(spend.id, data.id), eq(spend.householdId, household.id)));
  });
