import { beforeEach, describe, expect, it } from "vite-plus/test";

import { finishMigrations, resetTestDb, sql } from "#/testing/db.ts";
import { addCategory, addHousehold } from "#/testing/seed.ts";

const otherParts = async () =>
  await sql(
    `select type, name, sql from sqlite_master
     where tbl_name not in ('spend', 'income', 'transaction', 'd1_migrations') and name not like '\\_cf%' escape '\\'
     order by type, name`
  );

const addOldRows = async () => {
  const { householdId, userId } = await addHousehold("a");
  await addCategory(householdId, "food");
  await sql(
    "insert into bill (id, household_id, name, amount) values ('rent', ?, 'Rent', 700)",
    householdId
  );
  await sql(
    `insert into spend (id, household_id, category_id, amount, date, note, created_by_id, bill_id, paid_deleted_bill, created_at, updated_at) values
     ('full spend', ?1, 'food', 101, '2026-12-01', 'Lunch', ?2, 'rent', 0, 1001, 2001),
     ('spend of a deleted bill', ?1, null, 102, '2026-12-02', null, null, null, 1, 1002, 2002)`,
    householdId,
    userId
  );
  await sql(
    `insert into income (id, household_id, amount, date, note, created_by_id, created_at, updated_at) values
     ('full income', ?1, 103, '2026-12-03', 'Salary', ?2, 1003, 2003),
     ('bare income', ?1, 104, '2026-12-04', null, null, 1004, 2004)`,
    householdId,
    userId
  );
};

describe("moving spends and incomes into transactions (0007)", () => {
  beforeEach(async () => {
    await resetTestDb("0007_transactions.sql");
  });

  it("carries over every column of every row", async () => {
    await addOldRows();
    const spends = await sql("select * from spend order by id");
    const incomes = await sql("select * from income order by id");

    await finishMigrations("0008_budgets.sql");

    expect([spends.length, incomes.length]).toStrictEqual([2, 2]);
    await expect(
      sql('select * from "transaction" order by kind desc, id')
    ).resolves.toStrictEqual([
      ...spends.map((row) => ({ ...row, kind: "spend" })),
      ...incomes.map((row) => ({
        ...row,
        kind: "income",
        category_id: null,
        bill_id: null,
        paid_deleted_bill: 0,
      })),
    ]);
  });

  it("removes the two old tables, and leaves all others and their triggers alone", async () => {
    const before = await otherParts();

    await finishMigrations("0008_budgets.sql");

    await expect(otherParts()).resolves.toStrictEqual(before);
    expect(before.map(({ name }) => name)).toContain(
      "period_no_overlap_insert"
    );
    await expect(
      sql("select name from sqlite_master where name in ('spend', 'income')")
    ).resolves.toStrictEqual([]);
  });
});

const rowsOf = async (names: string[]) =>
  await Array.fromAsync(names, async (name) => {
    const rows = await sql(`select * from ${name} order by 1, 2`);

    return rows.map(({ period_id, budget_id, ...row }) => ({
      ...row,
      owner: period_id ?? budget_id ?? null,
    }));
  });

describe("calling a period a budget (0008)", () => {
  const RENAMED = {
    period: "budget",
    period_limit: "budget_limit",
    period_bill: "budget_bill",
  };

  beforeEach(async () => {
    await resetTestDb("0008_budgets.sql");
    const { householdId } = await addHousehold("a");
    await addCategory(householdId, "food");
    await sql(
      "insert into bill (id, household_id, name, amount) values ('rent', ?1, 'Rent', 700), ('internet', ?1, 'Internet', 30)",
      householdId
    );
    await sql(
      `insert into period (id, household_id, name, start_date, end_date, created_at, updated_at) values
       ('named', ?1, 'Holidays', '2026-11-25', '2026-12-24', 1001, 2001),
       ('bare', ?1, null, '2026-12-25', '2027-01-24', 1002, 2002)`,
      householdId
    );
    await sql(
      "insert into period_limit (period_id, category_id, amount) values ('named', 'food', 500), ('bare', 'food', 600)"
    );
    await sql(
      "insert into period_bill (period_id, bill_id, amount) values ('named', 'rent', 710), ('named', 'internet', null)"
    );
  });

  it("carries over every row, with its limits and bill amounts", async () => {
    const before = await rowsOf(Object.keys(RENAMED));

    await finishMigrations();

    expect(before.map((rows) => rows.length)).toStrictEqual([2, 2, 2]);
    await expect(rowsOf(Object.values(RENAMED))).resolves.toStrictEqual(before);
  });

  it("leaves nothing called a period, and still refuses a shared day", async () => {
    await finishMigrations();

    await expect(
      sql(
        "select name from sqlite_master where name like '%period%' or sql like '%period%'"
      )
    ).resolves.toStrictEqual([]);
    await expect(
      sql("update budget set end_date = '2026-12-25' where id = 'named'")
    ).rejects.toThrow("budgets overlap");
  });

  it("still removes limits and bill amounts together with their budget", async () => {
    await finishMigrations();

    await sql("delete from budget where id = 'named'");

    await expect(
      sql("select budget_id from budget_limit")
    ).resolves.toStrictEqual([{ budget_id: "bare" }]);
    await expect(sql("select * from budget_bill")).resolves.toStrictEqual([]);
  });
});
