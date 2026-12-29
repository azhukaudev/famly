import { getRequestHeaders } from "@tanstack/react-start/server";
import { eq } from "drizzle-orm";

import { db } from "#/db/index.ts";
import { household, householdMember } from "#/db/schema.ts";
import { UserError } from "#/lib/errors.ts";

import { auth } from "./auth.ts";

export const getUser = async () => {
  const session = await auth.api.getSession({ headers: getRequestHeaders() });

  return session?.user ?? null;
};

export const getHouseholdOf = async (userId: string) => {
  const [row] = await db
    .select({
      id: household.id,
      name: household.name,
      currency: household.currency,
      inviteCode: household.inviteCode,
      icon: household.icon,
      color: household.color,
    })
    .from(householdMember)
    .innerJoin(household, eq(household.id, householdMember.householdId))
    .where(eq(householdMember.userId, userId))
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

/** The signed-in user and their household. Every household-scoped query goes through this. */
export const requireMember = async () => {
  const user = await requireUser();
  const memberHousehold = await getHouseholdOf(user.id);

  if (!memberHousehold) {
    throw new UserError("You need to join a household first.");
  }

  return { user, household: memberHousehold };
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
