import { createServerFn } from "@tanstack/react-start";
import { eq } from "drizzle-orm";

import { user } from "#/db/auth-schema.ts";
import { db } from "#/db/index.ts";
import { requireUser } from "#/features/auth/server";

import { updateProfileInput } from "./schemas.ts";

/**
 * Changes only the given parts of the signed-in user's name and avatar, and returns all of them.
 * Passwords go through Better Auth.
 */
export const updateProfile = createServerFn({ method: "POST" })
  .validator(updateProfileInput)
  .handler(async ({ data }) => {
    const current = await requireUser();

    const [saved] = await db
      .update(user)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(user.id, current.id))
      .returning({ name: user.name, color: user.color, icon: user.icon });

    if (!saved) {
      throw new Error("The user was deleted during the save");
    }

    return saved;
  });
