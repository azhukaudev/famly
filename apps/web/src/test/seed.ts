import { todayUtc } from "#/features/periods/server";

import { sql } from "./db.ts";
import { signInAs } from "./session.ts";

/** The day `days` after `day` (both YYYY-MM-DD). */
export function shiftDays(day: string, days: number) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** A family with one member, signed in. */
export function addFamily(key: string) {
  const userId = `user-${key}`;
  const familyId = `family-${key}`;
  sql(
    "insert into user (id, name, email, email_verified) values (?, ?, ?, 0)",
    userId,
    key,
    `${key}@example.com`,
  );
  sql(
    "insert into family (id, name, currency, invite_code) values (?, ?, 'EUR', ?)",
    familyId,
    key,
    `invite-${key}`,
  );
  sql("insert into family_member (user_id, family_id) values (?, ?)", userId, familyId);
  signInAs(userId);
  return { userId, familyId };
}

export function addPeriod(familyId: string, id: string, startDate: string, endDate: string) {
  sql(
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

export function addCategory(familyId: string, id: string) {
  sql("insert into category (id, family_id, name) values (?, ?, ?)", id, familyId, id);
  return id;
}
