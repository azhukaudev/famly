import { beforeEach, describe, expect, it } from "vite-plus/test";

import { resetTestDb, sql } from "#/testing/db.ts";
import { addHousehold } from "#/testing/seed.ts";

import { totalsFor } from "./data.ts";

const january = ["2020-01-01", "2020-01-31"] as const;

const add = async (
  householdId: string,
  kind: string,
  date: string,
  amount: number
) => {
  await sql(
    'insert into "transaction" (id, household_id, kind, date, amount) values (?, ?, ?, ?, ?)',
    crypto.randomUUID(),
    householdId,
    kind,
    date,
    amount
  );
};

describe(totalsFor, () => {
  beforeEach(async () => {
    await resetTestDb();
  });

  it("is zero without transactions", async () => {
    const { householdId } = await addHousehold("a");

    await expect(totalsFor(householdId, ...january)).resolves.toStrictEqual({
      earned: 0,
      spent: 0,
    });
  });

  it("adds up each kind on its own, first and last day included", async () => {
    const { householdId } = await addHousehold("a");
    await add(householdId, "spend", "2019-12-31", 9000);
    await add(householdId, "spend", "2020-01-01", 1);
    await add(householdId, "spend", "2020-01-31", 20);
    await add(householdId, "spend", "2020-02-01", 9000);
    await add(householdId, "income", "2019-12-31", 9000);
    await add(householdId, "income", "2020-01-01", 300);
    await add(householdId, "income", "2020-01-31", 4000);
    await add(householdId, "income", "2020-02-01", 9000);

    await expect(totalsFor(householdId, ...january)).resolves.toStrictEqual({
      earned: 4300,
      spent: 21,
    });
  });

  it("leaves out other households", async () => {
    const theirs = await addHousehold("b");
    await add(theirs.householdId, "spend", "2020-01-10", 1);
    await add(theirs.householdId, "income", "2020-01-10", 1);
    const { householdId } = await addHousehold("a");

    await expect(totalsFor(householdId, ...january)).resolves.toStrictEqual({
      earned: 0,
      spent: 0,
    });
  });
});
