import { createServerFn } from "@tanstack/react-start";
import { env } from "cloudflare:workers";
import { asc, eq } from "drizzle-orm";

import { user as userTable } from "#/db/auth-schema.ts";
import { db } from "#/db/index.ts";
import { category, household, householdMember } from "#/db/schema.ts";
import {
  getHouseholdOf,
  getUser,
  isUniqueViolation,
  requireMember,
  requireUser,
} from "#/features/auth/server";
import { DEFAULT_CATEGORIES } from "#/features/categories";
import { UserError } from "#/lib/errors.ts";

import {
  createHouseholdInput,
  joinHouseholdInput,
  updateHouseholdInput,
} from "./schemas.ts";

/** The signed-in user and their household (null until they create or join one). */
export const getViewer = createServerFn().handler(async () => {
  const user = await getUser();

  if (!user) {
    return null;
  }

  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      icon: user.icon ?? "smile",
      color: user.color ?? "#64748b",
    },
    household: await getHouseholdOf(user.id),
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

const ALREADY_IN = "You are already in a household.";

const requireNewcomer = async () => {
  const user = await requireUser();

  if (await getHouseholdOf(user.id)) {
    throw new UserError(ALREADY_IN);
  }

  return user;
};

export const createHousehold = createServerFn({ method: "POST" })
  .validator(createHouseholdInput)
  .handler(async ({ data }) => {
    const user = await requireNewcomer();
    const householdId = crypto.randomUUID();
    await db.batch([
      db.insert(household).values({
        id: householdId,
        name: data.name,
        currency: data.currency,
        inviteCode: newInviteCode(),
      }),
      db.insert(householdMember).values({ userId: user.id, householdId }),
      db
        .insert(category)
        .values(DEFAULT_CATEGORIES.map((item) => ({ ...item, householdId }))),
    ]);
  });

export const joinHousehold = createServerFn({ method: "POST" })
  .validator(joinHouseholdInput)
  .handler(async ({ data }) => {
    const user = await requireNewcomer();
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
        throw new UserError(ALREADY_IN, { cause: error });
      }

      throw error;
    }
  });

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
