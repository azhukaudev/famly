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
import { bill, category, transaction } from "#/db/schema.ts";
import { requireMember } from "#/features/auth/server";
import { isForeignKeyViolation, UserError } from "#/lib/errors.ts";
import { idInput } from "#/lib/schemas.ts";
import { TRANSACTION_KINDS } from "#/lib/transaction-kinds.ts";

import { transactionInput } from "./schemas.ts";

export type Transaction = Awaited<
  ReturnType<typeof listTransactions>
>["rows"][number];

/** One page of the household's transactions, or of one kind's, or of one day's. */
export const listTransactions = createServerFn()
  .validator(
    pageInput.extend({
      kind: z.enum(TRANSACTION_KINDS).optional(),
      date: z.iso.date().optional(),
    })
  )
  .handler(async ({ data }) => {
    const { household } = await requireMember();

    const found = await db
      .select({
        id: transaction.id,
        kind: transaction.kind,
        amount: transaction.amount,
        date: transaction.date,
        createdAt: transaction.createdAt,
        note: transaction.note,
        categoryId: transaction.categoryId,
        billId: transaction.billId,
        categoryName: category.name,
        categoryColor: category.color,
        categoryIcon: category.icon,
        addedBy: user.name,
        addedByIcon: user.icon,
        addedByColor: user.color,
      })
      .from(transaction)
      .leftJoin(category, eq(category.id, transaction.categoryId))
      .leftJoin(user, eq(user.id, transaction.createdById))
      .where(
        and(
          eq(transaction.householdId, household.id),
          data.kind === undefined ? undefined : eq(transaction.kind, data.kind),
          data.date === undefined ? undefined : eq(transaction.date, data.date),
          isAfter(transaction, data.after)
        )
      )
      .orderBy(...newestFirst(transaction))
      .limit(PAGE_LIMIT);

    return toPage(found);
  });

export const saveTransaction = createServerFn({ method: "POST" })
  .validator(transactionInput)
  .handler(async ({ data }) => {
    const { user: member, household } = await requireMember();

    const links =
      data.kind === "spend"
        ? {
            categoryId: data.categoryId,
            billId: data.billId,
            paidDeletedBill: data.billId === null ? undefined : false,
          }
        : { categoryId: null, billId: null, paidDeletedBill: false };

    if (links.categoryId !== null) {
      const [owned] = await db
        .select({ id: category.id })
        .from(category)
        .where(
          and(
            eq(category.id, links.categoryId),
            eq(category.householdId, household.id)
          )
        )
        .limit(1);

      if (!owned) {
        throw new UserError("This category no longer exists.");
      }
    }

    if (links.billId !== null) {
      const [owned] = await db
        .select({ id: bill.id })
        .from(bill)
        .where(
          and(eq(bill.id, links.billId), eq(bill.householdId, household.id))
        )
        .limit(1);

      if (!owned) {
        throw new UserError("This bill no longer exists.");
      }
    }

    const values = {
      kind: data.kind,
      amount: data.amount,
      ...links,
      date: data.date,
      note: data.note === "" ? null : data.note,
    };

    try {
      if (data.id === undefined) {
        await db.insert(transaction).values({
          ...values,
          householdId: household.id,
          createdById: member.id,
        });
      } else {
        const updated = await db
          .update(transaction)
          .set(values)
          .where(
            and(
              eq(transaction.id, data.id),
              eq(transaction.householdId, household.id)
            )
          )
          .returning({ id: transaction.id });

        if (updated.length === 0) {
          throw new UserError("This transaction no longer exists.");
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

export const deleteTransaction = createServerFn({ method: "POST" })
  .validator(idInput)
  .handler(async ({ data }) => {
    const { household } = await requireMember();
    await db
      .delete(transaction)
      .where(
        and(
          eq(transaction.id, data.id),
          eq(transaction.householdId, household.id)
        )
      );
  });
