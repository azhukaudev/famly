import { todayUtc } from "#/features/periods/server";
import { sql } from "#/test/db.ts";

import { shiftDays } from "./dates.ts";
import { signInAs } from "./session.ts";

/** A family with one member, signed in. */
export async function addFamily(key: string) {
  const userId = `user-${key}`;
  const familyId = `family-${key}`;
  await sql(
    "insert into user (id, name, email, email_verified) values (?, ?, ?, 0)",
    userId,
    key,
    `${key}@example.com`,
  );
  await sql(
    "insert into family (id, name, currency, invite_code) values (?, ?, 'EUR', ?)",
    familyId,
    key,
    `invite-${key}`,
  );
  await sql("insert into family_member (user_id, family_id) values (?, ?)", userId, familyId);
  signInAs(userId);
  return { userId, familyId };
}

export async function addPeriod(familyId: string, id: string, startDate: string, endDate: string) {
  await sql(
    "insert into period (id, family_id, name, start_date, end_date) values (?, ?, ?, ?, ?)",
    id,
    familyId,
    id,
    startDate,
    endDate,
  );
  return { id, startDate, endDate };
}

/**
 * A period around today, wide enough that a test never runs across its edge. Bills get their
 * added day from SQLite's clock, so periods follow the real date rather than a fake one.
 */
export function addCurrentPeriod(familyId: string, id = `${familyId}-now`) {
  const today = todayUtc();
  return addPeriod(familyId, id, shiftDays(today, -10), shiftDays(today, 10));
}

export async function addCategory(familyId: string, id: string) {
  await sql("insert into category (id, family_id, name) values (?, ?, ?)", id, familyId, id);
  return id;
}
