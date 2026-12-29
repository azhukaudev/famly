import { createServerFn } from "@tanstack/react-start";
import { and, eq } from "drizzle-orm";

import { user } from "#/db/auth-schema.ts";
import { db } from "#/db/index.ts";
import {
  isAfter,
  newestFirst,
  PAGE_LIMIT,
  pageInput,
  toPage,
} from "#/db/pages.ts";
import { income } from "#/db/schema.ts";
import { requireMember } from "#/features/auth/server";
import { UserError } from "#/lib/errors.ts";
import { idInput } from "#/lib/schemas.ts";

import { incomeInput } from "./schemas.ts";

export type Income = Awaited<ReturnType<typeof listIncomes>>["rows"][number];

/** One page of the household's incomes. */
export const listIncomes = createServerFn()
  .validator(pageInput)
  .handler(async ({ data }) => {
    const { household } = await requireMember();

    const found = await db
      .select({
        id: income.id,
        amount: income.amount,
        date: income.date,
        createdAt: income.createdAt,
        note: income.note,
        addedBy: user.name,
        addedByIcon: user.icon,
        addedByColor: user.color,
      })
      .from(income)
      .leftJoin(user, eq(user.id, income.createdById))
      .where(
        and(eq(income.householdId, household.id), isAfter(income, data.after))
      )
      .orderBy(...newestFirst(income))
      .limit(PAGE_LIMIT);

    return toPage(found);
  });

export const saveIncome = createServerFn({ method: "POST" })
  .validator(incomeInput)
  .handler(async ({ data }) => {
    const { user: member, household } = await requireMember();

    const values = {
      amount: data.amount,
      date: data.date,
      note: data.note === "" ? null : data.note,
    };

    if (data.id === undefined) {
      await db.insert(income).values({
        ...values,
        householdId: household.id,
        createdById: member.id,
      });
    } else {
      const updated = await db
        .update(income)
        .set(values)
        .where(
          and(eq(income.id, data.id), eq(income.householdId, household.id))
        )
        .returning({ id: income.id });

      if (updated.length === 0) {
        throw new UserError("This income no longer exists.");
      }
    }
  });

export const deleteIncome = createServerFn({ method: "POST" })
  .validator(idInput)
  .handler(async ({ data }) => {
    const { household } = await requireMember();
    await db
      .delete(income)
      .where(and(eq(income.id, data.id), eq(income.householdId, household.id)));
  });
