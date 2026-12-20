import { createServerFn } from "@tanstack/react-start";
import { and, asc, eq } from "drizzle-orm";

import { db } from "#/db/index.ts";
import { category } from "#/db/schema.ts";
import { UserError } from "#/lib/errors.ts";
import { idInput } from "#/lib/schemas.ts";
import { isUniqueViolation, requireMember } from "#/features/auth/server";

import { categoryInput } from "./schemas.ts";

export type Category = Awaited<ReturnType<typeof listCategories>>[number];

export const listCategories = createServerFn().handler(async () => {
  const { family } = await requireMember();
  return db
    .select({
      id: category.id,
      name: category.name,
      color: category.color,
      icon: category.icon,
    })
    .from(category)
    .where(eq(category.familyId, family.id))
    .orderBy(asc(category.name));
});

export const saveCategory = createServerFn({ method: "POST" })
  .validator(categoryInput)
  .handler(async ({ data }) => {
    const { family } = await requireMember();
    const values = {
      name: data.name,
      color: data.color,
      icon: data.icon,
    };

    try {
      if (data.id) {
        const updated = await db
          .update(category)
          .set(values)
          .where(and(eq(category.id, data.id), eq(category.familyId, family.id)))
          .returning({ id: category.id });
        if (updated.length === 0) {
          throw new UserError("This category no longer exists.");
        }
      } else {
        await db.insert(category).values({ ...values, familyId: family.id });
      }
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new UserError(`A category named "${data.name}" already exists.`, { cause: error });
      }
      throw error;
    }
  });

export const deleteCategory = createServerFn({ method: "POST" })
  .validator(idInput)
  .handler(async ({ data }) => {
    const { family } = await requireMember();
    // Spends in this category become "Uncategorized" (ON DELETE SET NULL).
    await db
      .delete(category)
      .where(and(eq(category.id, data.id), eq(category.familyId, family.id)));
  });
