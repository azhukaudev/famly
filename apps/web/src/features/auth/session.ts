import { getRequest, getRequestHeaders } from "@tanstack/react-start/server";
import { desc, eq } from "drizzle-orm";

import { db } from "#/db/index.ts";
import { household, householdMember } from "#/db/schema.ts";
import { UserError } from "#/lib/errors.ts";
import { HOUSEHOLD_HEADER } from "#/lib/shown-household.ts";

import { auth } from "./auth.ts";

export const getUser = async () => {
  const session = await auth.api.getSession({ headers: getRequestHeaders() });

  return session?.user ?? null;
};

const findHouseholds = async (userId: string) =>
  await db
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
    .orderBy(desc(householdMember.openedAt));

const foundFor = new WeakMap<Request, ReturnType<typeof findHouseholds>>();

/**
 * Every household of the signed-in person, the one they opened last first. All parts of a page that
 * loads get the same answer, even when the person opens another one on a second device meanwhile.
 */
export const getHouseholdsOf = async (userId: string) => {
  const request = getRequest();
  const households = foundFor.get(request) ?? findHouseholds(userId);
  foundFor.set(request, households);

  return await households;
};

export const NOT_A_MEMBER = "You are not in this household.";

export const requireUser = async () => {
  const user = await getUser();

  if (!user) {
    throw new UserError("You need to sign in.");
  }

  return user;
};

/**
 * The signed-in user and the household on their screen. Every household-scoped query goes through
 * this. A page that is only loading doesn't name a household, and gets the one opened last.
 */
export const requireMember = async () => {
  const user = await requireUser();
  const households = await getHouseholdsOf(user.id);
  const [openedLast] = households;

  if (!openedLast) {
    throw new UserError("You need to join a household first.");
  }

  const shown = getRequestHeaders().get(HOUSEHOLD_HEADER);

  if (shown === null) {
    return { user, household: openedLast };
  }

  const found = households.find(({ id }) => id === shown);

  if (!found) {
    throw new UserError(NOT_A_MEMBER);
  }

  return { user, household: found };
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
