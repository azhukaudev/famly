import { getRequestHeaders } from "@tanstack/react-start/server";
import { eq } from "drizzle-orm";

import { db } from "#/db/index.ts";
import { family, familyMember } from "#/db/schema.ts";
import { UserError } from "#/lib/errors.ts";

import { auth } from "./auth.ts";

export const getUser = async () => {
  const session = await auth.api.getSession({ headers: getRequestHeaders() });

  return session?.user ?? null;
};

export const getFamilyOf = async (userId: string) => {
  const [row] = await db
    .select({
      id: family.id,
      name: family.name,
      currency: family.currency,
      inviteCode: family.inviteCode,
      icon: family.icon,
      color: family.color,
    })
    .from(familyMember)
    .innerJoin(family, eq(family.id, familyMember.familyId))
    .where(eq(familyMember.userId, userId))
    .limit(1);

  return row ?? null;
};

export const requireUser = async () => {
  const user = await getUser();

  if (!user) {
    throw new UserError("You need to sign in.");
  }

  return user;
};

/** The signed-in user and their family. Every family-scoped query goes through this. */
export const requireMember = async () => {
  const user = await requireUser();
  const memberFamily = await getFamilyOf(user.id);

  if (!memberFamily) {
    throw new UserError("You need to join a family first.");
  }

  return { user, family: memberFamily };
};

/** Drizzle wraps D1 errors, so look through the whole cause chain. */
export const isUniqueViolation = (cause: unknown) => {
  let current: unknown = cause;

  while (current instanceof Error) {
    if (current.message.includes("UNIQUE constraint failed")) {
      return true;
    }

    current = current.cause;
  }

  return false;
};
