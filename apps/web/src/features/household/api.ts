import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { env } from "cloudflare:workers";
import { and, asc, eq } from "drizzle-orm";

import { user as userTable } from "#/db/auth-schema.ts";
import { db } from "#/db/index.ts";
import { category, household, householdMember } from "#/db/schema.ts";
import {
  getHouseholdsOf,
  getUser,
  isUniqueViolation,
  NOT_A_MEMBER,
  requireMember,
  requireUser,
} from "#/features/auth/server";
import { DEFAULT_CATEGORIES } from "#/features/categories";
import { UserError } from "#/lib/errors.ts";
import { HOUSEHOLD_HEADER } from "#/lib/shown-household.ts";

import {
  createHouseholdInput,
  joinHouseholdInput,
  openHouseholdInput,
  updateHouseholdInput,
} from "./schemas.ts";

/** The signed-in user, their households, and the open one (null until they create or join one). */
export const getViewer = createServerFn().handler(async () => {
  const user = await getUser();

  if (!user) {
    return null;
  }

  const households = await getHouseholdsOf(user.id);
  const shown = getRequestHeaders().get(HOUSEHOLD_HEADER);

  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      icon: user.icon ?? "smile",
      color: user.color ?? "#64748b",
    },
    household:
      households.find(({ id }) => id === shown) ?? households[0] ?? null,
    households: households
      .map(({ id, name, icon, color }) => ({ id, name, icon, color }))
      .toSorted((a, b) => a.name.localeCompare(b.name, "en")),
  };
});

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

const newInviteCode = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(8));

  return Array.from(
    bytes,
    (byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length]
  ).join("");
};

export const createHousehold = createServerFn({ method: "POST" })
  .validator(createHouseholdInput)
  .handler(async ({ data }) => {
    const user = await requireUser();
    const { id: householdId, name, currency } = data;

    try {
      await db.batch([
        db.insert(household).values({
          name,
          currency,
          id: householdId,
          inviteCode: newInviteCode(),
        }),
        db.insert(householdMember).values({ userId: user.id, householdId }),
        db
          .insert(category)
          .values(DEFAULT_CATEGORIES.map((item) => ({ ...item, householdId }))),
      ]);
    } catch (error) {
      if (!isUniqueViolation(error)) {
        throw error;
      }

      await markOpened(user.id, householdId);
      await db
        .update(household)
        .set({ name, currency })
        .where(eq(household.id, householdId));
    }
  });

export const joinHousehold = createServerFn({ method: "POST" })
  .validator(joinHouseholdInput)
  .handler(async ({ data }) => {
    const user = await requireUser();
    const { success } = await env.JOIN_LIMITER.limit({ key: user.id });

    if (!success) {
      throw new UserError("Too many tries. Wait a minute and try again.");
    }

    const [match] = await db
      .select({ id: household.id })
      .from(household)
      .where(eq(household.inviteCode, data.code))
      .limit(1);

    if (!match) {
      throw new UserError("No household has this invite code.");
    }

    try {
      await db
        .insert(householdMember)
        .values({ userId: user.id, householdId: match.id });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new UserError("You are already in this household.", {
          cause: error,
        });
      }

      throw error;
    }
  });

/** Makes this the household that opens next, on every device. */
export const openHousehold = createServerFn({ method: "POST" })
  .validator(openHouseholdInput)
  .handler(async ({ data }) => {
    const user = await requireUser();
    await markOpened(user.id, data.id);
  });

const markOpened = async (userId: string, householdId: string) => {
  const opened = await db
    .update(householdMember)
    .set({ openedAt: new Date() })
    .where(
      and(
        eq(householdMember.userId, userId),
        eq(householdMember.householdId, householdId)
      )
    )
    .returning({ id: householdMember.householdId });

  if (opened.length === 0) {
    throw new UserError(NOT_A_MEMBER);
  }
};

/** Changes only the given values, and returns all of them. */
export const updateHousehold = createServerFn({ method: "POST" })
  .validator(updateHouseholdInput)
  .handler(async ({ data }) => {
    const { household: memberHousehold } = await requireMember();

    const [saved] = await db
      .update(household)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(household.id, memberHousehold.id))
      .returning({
        name: household.name,
        color: household.color,
        icon: household.icon,
      });

    if (!saved) {
      throw new Error("The household was deleted during the save");
    }

    return saved;
  });

export const listMembers = createServerFn().handler(async () => {
  const { household: memberHousehold } = await requireMember();

  return await db
    .select({
      id: userTable.id,
      name: userTable.name,
      email: userTable.email,
      icon: userTable.icon,
      color: userTable.color,
    })
    .from(householdMember)
    .innerJoin(userTable, eq(userTable.id, householdMember.userId))
    .where(eq(householdMember.householdId, memberHousehold.id))
    .orderBy(asc(householdMember.joinedAt));
});
