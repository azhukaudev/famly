import { createServerFn } from "@tanstack/react-start";
import { env } from "cloudflare:workers";
import { asc, eq } from "drizzle-orm";

import { db } from "#/db/index.ts";
import { category, family, familyMember, user } from "#/db/schema.ts";
import { UserError } from "#/lib/errors.ts";
import { DEFAULT_CATEGORIES } from "#/features/categories";
import {
  getFamilyOf,
  getUser,
  isUniqueViolation,
  requireMember,
  requireUser,
} from "#/features/auth/server";

import { createFamilyInput, joinFamilyInput, updateFamilyInput } from "./schemas.ts";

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
      // Database defaults always fill these; the session types them as optional.
      icon: user.icon ?? "smile",
      color: user.color ?? "#64748b",
    },
    family: await getFamilyOf(user.id),
  };
});

// No look-alike characters (0/O, 1/I), so codes are easy to read out loud.
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function newInviteCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length]).join("");
}

export const createFamily = createServerFn({ method: "POST" })
  .validator(createFamilyInput)
  .handler(async ({ data }) => {
    const user = await requireUser();
    if (await getFamilyOf(user.id)) {
      throw new UserError("You are already in a family.");
    }

    const familyId = crypto.randomUUID();
    // D1 has no interactive transactions; a batch runs all statements or none.
    await db.batch([
      db.insert(family).values({
        id: familyId,
        name: data.name,
        currency: data.currency,
        inviteCode: newInviteCode(),
      }),
      db.insert(familyMember).values({ userId: user.id, familyId }),
      db.insert(category).values(DEFAULT_CATEGORIES.map((item) => ({ ...item, familyId }))),
    ]);
  });

export const joinFamily = createServerFn({ method: "POST" })
  .validator(joinFamilyInput)
  .handler(async ({ data }) => {
    const user = await requireUser();
    // Checked first, so this answer says nothing about whether the code is real.
    if (await getFamilyOf(user.id)) {
      throw new UserError("You are already in a family.");
    }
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
      await db.insert(familyMember).values({ userId: user.id, familyId: match.id });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new UserError("You are already in a family.", { cause: error });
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
      // Without any change there would be nothing to set.
      .set({ ...data, updatedAt: new Date() })
      .where(eq(family.id, memberFamily.id))
      .returning({ name: family.name, color: family.color, icon: family.icon });
    return saved;
  });

export const listMembers = createServerFn().handler(async () => {
  const { family: memberFamily } = await requireMember();
  return db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      icon: user.icon,
      color: user.color,
    })
    .from(familyMember)
    .innerJoin(user, eq(user.id, familyMember.userId))
    .where(eq(familyMember.familyId, memberFamily.id))
    .orderBy(asc(familyMember.joinedAt));
});
