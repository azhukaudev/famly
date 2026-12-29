import { createServerFn } from "@tanstack/react-start";
import { and, asc, eq } from "drizzle-orm";

import { db } from "#/db/index.ts";
import { category } from "#/db/schema.ts";
import { isUniqueViolation, requireMember } from "#/features/auth/server";
import { UserError } from "#/lib/errors.ts";
import { idInput } from "#/lib/schemas.ts";

import { categoryInput } from "./schemas.ts";

export type Category = Awaited<ReturnType<typeof listCategories>>[number];

export const listCategories = createServerFn().handler(async () => {
  const { household } = await requireMember();

  return await db
    .select({
      id: category.id,
      name: category.name,
      color: category.color,
      icon: category.icon,
    })
    .from(category)
    .where(eq(category.householdId, household.id))
    .orderBy(asc(category.name));
});

export const saveCategory = createServerFn({ method: "POST" })
  .validator(categoryInput)
  .handler(async ({ data }) => {
    const { household } = await requireMember();

    const values = {
      name: data.name,
      color: data.color,
      icon: data.icon,
    };

    try {
      if (data.id === undefined) {
        await db
          .insert(category)
          .values({ ...values, householdId: household.id });
      } else {
        const updated = await db
          .update(category)
          .set(values)
          .where(
            and(
              eq(category.id, data.id),
              eq(category.householdId, household.id)
            )
          )
          .returning({ id: category.id });

        if (updated.length === 0) {
          throw new UserError("This category no longer exists.");
        }
      }
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new UserError(`A category named "${data.name}" already exists.`, {
          cause: error,
        });
      }

      throw error;
    }
  });

export const deleteCategory = createServerFn({ method: "POST" })
  .validator(idInput)
  .handler(async ({ data }) => {
    const { household } = await requireMember();
    await db
      .delete(category)
      .where(
        and(eq(category.id, data.id), eq(category.householdId, household.id))
      );
  });
