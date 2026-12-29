import { createServerFn } from "@tanstack/react-start";
import { env } from "cloudflare:workers";
import { asc, eq } from "drizzle-orm";

import { user as userTable } from "#/db/auth-schema.ts";
import { db } from "#/db/index.ts";
import { category, family, familyMember } from "#/db/schema.ts";
import {
  getFamilyOf,
  getUser,
  isUniqueViolation,
  requireMember,
  requireUser,
} from "#/features/auth/server";
import { DEFAULT_CATEGORIES } from "#/features/categories";
import { UserError } from "#/lib/errors.ts";

import {
  createFamilyInput,
  joinFamilyInput,
  updateFamilyInput,
} from "./schemas.ts";

/** The signed-in user and their family (null until they create or join one). */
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
    family: await getFamilyOf(user.id),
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

const ALREADY_IN = "You are already in a family.";

const requireNewcomer = async () => {
  const user = await requireUser();

  if (await getFamilyOf(user.id)) {
    throw new UserError(ALREADY_IN);
  }

  return user;
};

export const createFamily = createServerFn({ method: "POST" })
  .validator(createFamilyInput)
  .handler(async ({ data }) => {
    const user = await requireNewcomer();
    const familyId = crypto.randomUUID();
    await db.batch([
      db.insert(family).values({
        id: familyId,
        name: data.name,
        currency: data.currency,
        inviteCode: newInviteCode(),
      }),
      db.insert(familyMember).values({ userId: user.id, familyId }),
      db
        .insert(category)
        .values(DEFAULT_CATEGORIES.map((item) => ({ ...item, familyId }))),
    ]);
  });

export const joinFamily = createServerFn({ method: "POST" })
  .validator(joinFamilyInput)
  .handler(async ({ data }) => {
    const user = await requireNewcomer();
    const { success } = await env.JOIN_LIMITER.limit({ key: user.id });

    if (!success) {
      throw new UserError("Too many tries. Wait a minute and try again.");
    }

    const [match] = await db
      .select({ id: family.id })
      .from(family)
      .where(eq(family.inviteCode, data.code))
      .limit(1);

    if (!match) {
      throw new UserError("No family has this invite code.");
    }

    try {
      await db
        .insert(familyMember)
        .values({ userId: user.id, familyId: match.id });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new UserError(ALREADY_IN, { cause: error });
      }

      throw error;
    }
  });

/** Changes only the given values, and returns all of them. */
export const updateFamily = createServerFn({ method: "POST" })
  .validator(updateFamilyInput)
  .handler(async ({ data }) => {
    const { family: memberFamily } = await requireMember();

    const [saved] = await db
      .update(family)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(family.id, memberFamily.id))
      .returning({ name: family.name, color: family.color, icon: family.icon });

    if (!saved) {
      throw new Error("The family was deleted during the save");
    }

    return saved;
  });

export const listMembers = createServerFn().handler(async () => {
  const { family: memberFamily } = await requireMember();

  return await db
    .select({
      id: userTable.id,
      name: userTable.name,
      email: userTable.email,
      icon: userTable.icon,
      color: userTable.color,
    })
    .from(familyMember)
    .innerJoin(userTable, eq(userTable.id, familyMember.userId))
    .where(eq(familyMember.familyId, memberFamily.id))
    .orderBy(asc(familyMember.joinedAt));
});
