import { createServerFn } from "@tanstack/react-start";
import { eq } from "drizzle-orm";

import { db } from "#/db/index.ts";
import { user } from "#/db/schema.ts";
import { requireUser } from "#/features/auth/server";

import { updateProfileInput } from "./schemas.ts";

/** Updates the signed-in user's name and avatar. Passwords go through Better Auth. */
export const updateProfile = createServerFn({ method: "POST" })
  .validator(updateProfileInput)
  .handler(async ({ data }) => {
    const current = await requireUser();
    await db
      .update(user)
      .set({ name: data.name, icon: data.icon, color: data.color })
      .where(eq(user.id, current.id));
  });
