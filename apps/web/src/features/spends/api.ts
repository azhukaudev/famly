import { createServerFn } from "@tanstack/react-start";
import { and, desc, eq } from "drizzle-orm";

import { db } from "#/db/index.ts";
import { bill, category, spend, user } from "#/db/schema.ts";
import { isForeignKeyViolation, UserError } from "#/lib/errors.ts";
import { idInput } from "#/lib/schemas.ts";
import { requireMember } from "#/features/auth/server";

import { spendInput } from "./schemas.ts";

export type Spend = Awaited<ReturnType<typeof listSpends>>[number];

export const listSpends = createServerFn().handler(async () => {
  const { family } = await requireMember();
  return db
    .select({
      id: spend.id,
      amount: spend.amount,
      date: spend.date,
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
    .where(eq(spend.familyId, family.id))
    .orderBy(desc(spend.date), desc(spend.createdAt));
});

export const saveSpend = createServerFn({ method: "POST" })
  .validator(spendInput)
  .handler(async ({ data }) => {
    const { user: member, family } = await requireMember();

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

    if (data.billId) {
      const [owned] = await db
        .select({ id: bill.id })
        .from(bill)
        .where(and(eq(bill.id, data.billId), eq(bill.familyId, family.id)))
        .limit(1);
      if (!owned) {
        throw new UserError("This bill no longer exists.");
      }
    }

    const values = {
      amount: data.amount,
      categoryId: data.categoryId,
      // Undefined keeps the current link on edit (Drizzle skips it) and means none on insert.
      billId: data.billId,
      // Now it's about this bill, not about the deleted one it once paid.
      paidDeletedBill: data.billId ? false : undefined,
      date: data.date,
      note: data.note || null,
    };

    try {
      if (data.id) {
        const updated = await db
          .update(spend)
          .set(values)
          .where(and(eq(spend.id, data.id), eq(spend.familyId, family.id)))
          .returning({ id: spend.id });
        if (updated.length === 0) {
          throw new UserError("This spend no longer exists.");
        }
      } else {
        await db.insert(spend).values({ ...values, familyId: family.id, createdById: member.id });
      }
    } catch (error) {
      // The bill or category was deleted between the check and the save. Nothing was saved.
      if (isForeignKeyViolation(error)) {
        throw new UserError("This bill or category just changed. Try again.", { cause: error });
      }
      throw error;
    }
  });

export const deleteSpend = createServerFn({ method: "POST" })
  .validator(idInput)
  .handler(async ({ data }) => {
    const { family } = await requireMember();
    await db.delete(spend).where(and(eq(spend.id, data.id), eq(spend.familyId, family.id)));
  });
