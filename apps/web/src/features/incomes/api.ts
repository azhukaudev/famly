import { createServerFn } from "@tanstack/react-start";
import { and, desc, eq } from "drizzle-orm";

import { db } from "#/db/index.ts";
import { income, user } from "#/db/schema.ts";
import { UserError } from "#/lib/errors.ts";
import { idInput } from "#/lib/schemas.ts";
import { requireMember } from "#/features/auth/server";

import { incomeInput } from "./schemas.ts";

export type Income = Awaited<ReturnType<typeof listIncomes>>[number];

export const listIncomes = createServerFn().handler(async () => {
  const { family } = await requireMember();
  return db
    .select({
      id: income.id,
      amount: income.amount,
      date: income.date,
      note: income.note,
      addedBy: user.name,
      addedByIcon: user.icon,
      addedByColor: user.color,
    })
    .from(income)
    .leftJoin(user, eq(user.id, income.createdById))
    .where(eq(income.familyId, family.id))
    .orderBy(desc(income.date), desc(income.createdAt));
});

export const saveIncome = createServerFn({ method: "POST" })
  .validator(incomeInput)
  .handler(async ({ data }) => {
    const { user: member, family } = await requireMember();
    const values = { amount: data.amount, date: data.date, note: data.note || null };

    if (data.id) {
      const updated = await db
        .update(income)
        .set(values)
        .where(and(eq(income.id, data.id), eq(income.familyId, family.id)))
        .returning({ id: income.id });
      if (updated.length === 0) {
        throw new UserError("This income no longer exists.");
      }
    } else {
      await db.insert(income).values({ ...values, familyId: family.id, createdById: member.id });
    }
  });

export const deleteIncome = createServerFn({ method: "POST" })
  .validator(idInput)
  .handler(async ({ data }) => {
    const { family } = await requireMember();
    await db.delete(income).where(and(eq(income.id, data.id), eq(income.familyId, family.id)));
  });
