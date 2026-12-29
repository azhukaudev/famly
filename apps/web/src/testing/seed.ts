import { todayUtc } from "#/features/periods/server";
import { sql } from "#/testing/db.ts";

import { shiftDays } from "./dates.ts";
import { signInAs, signedInUser } from "./session.ts";

/** A household with one member, signed in. */
export const addHousehold = async (key: string) => {
  const userId = `user-${key}`;
  const householdId = `household-${key}`;
  await sql(
    "insert into user (id, name, email, email_verified) values (?, ?, ?, 0)",
    userId,
    key,
    `${key}@example.com`
  );
  await sql(
    "insert into household (id, name, currency, invite_code) values (?, ?, 'EUR', ?)",
    householdId,
    key,
    `invite-${key}`
  );
  await sql(
    "insert into household_member (user_id, household_id) values (?, ?)",
    userId,
    householdId
  );
  signInAs(userId);

  return { userId, householdId };
};

/** Puts a person in one more household, which they opened at `openedAt`. */
export const addMember = async (
  userId: string,
  householdId: string,
  openedAt: number
) => {
  await sql(
    "insert into household_member (user_id, household_id, opened_at) values (?, ?, ?)",
    userId,
    householdId,
    openedAt
  );
};

export const addPeriod = async (
  householdId: string,
  id: string,
  startDate: string,
  endDate: string
) => {
  await sql(
    "insert into period (id, household_id, name, start_date, end_date) values (?, ?, ?, ?, ?)",
    id,
    householdId,
    id,
    startDate,
    endDate
  );

  return { id, startDate, endDate };
};

/**
 * A period around today, wide enough that a test never runs across its edge. Bills get their
 * added day from SQLite's clock, so periods follow the real date rather than a fake one.
 */
export const addCurrentPeriod = async (
  householdId: string,
  id = `${householdId}-now`
) => {
  const today = todayUtc();

  return await addPeriod(
    householdId,
    id,
    shiftDays(today, -10),
    shiftDays(today, 10)
  );
};

/** The id of the signed-in household's bill with this name. */
export const billId = async (name: string) => {
  const [bill] = await sql(
    `select bill.id from bill
     join household_member on household_member.household_id = bill.household_id
     where bill.name = ? and household_member.user_id = ?`,
    name,
    signedInUser()
  );

  if (!bill) {
    throw new Error(`There is no bill "${name}"`);
  }

  return String(bill.id);
};

export const addCategory = async (householdId: string, id: string) => {
  await sql(
    "insert into category (id, household_id, name) values (?, ?, ?)",
    id,
    householdId,
    id
  );

  return id;
};
