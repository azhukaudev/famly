import { fc, test } from "@fast-check/vitest";
import { beforeEach, describe, expect, it } from "vite-plus/test";

import type { Cursor } from "#/db/pages.ts";
import { TRANSACTION_KINDS } from "#/lib/transaction-kinds.ts";
import type { TransactionKind } from "#/lib/transaction-kinds.ts";
import { resetTestDb, sql } from "#/testing/db.ts";
import { addHousehold } from "#/testing/seed.ts";

import { listTransactions } from "./api.ts";

interface Row {
  id: string;
  kind: TransactionKind;
  date: string;
  createdAt: number;
}

interface Filter {
  kind?: TransactionKind;
  date?: string;
}

const addTransactions = async (householdId: string, rows: Row[]) => {
  await sql(
    `insert into "transaction" (id, household_id, kind, amount, date, created_at)
     select value ->> 'id', ?, value ->> 'kind', 100, value ->> 'date', value ->> 'createdAt' from json_each(?)`,
    householdId,
    JSON.stringify(rows)
  );
};

const readPages = async (
  filter: Filter = {},
  after: Cursor | null = null
): Promise<string[][]> => {
  const { rows, next } = await listTransactions({ data: { ...filter, after } });
  const ids = rows.map(({ id }) => id);

  return next === null ? [ids] : [ids, ...(await readPages(filter, next))];
};

const many = (count: number, kind: TransactionKind = "spend") =>
  Array.from({ length: count }, (_, index) => ({
    kind,
    id: `${kind}-${index}`,
    date: "2026-12-01",
    createdAt: index,
  }));

describe("reading transactions page by page", () => {
  beforeEach(async () => {
    await resetTestDb();
  });

  it.each([
    { count: 0, sizes: [0] },
    { count: 50, sizes: [50] },
    { count: 51, sizes: [50, 1] },
    { count: 101, sizes: [50, 50, 1] },
  ])(
    "gives $count transactions as pages of $sizes",
    async ({ count, sizes }) => {
      const { householdId } = await addHousehold("a");
      await addTransactions(householdId, many(count));

      const pages = await readPages();

      expect(pages.map((ids) => ids.length)).toStrictEqual(sizes);
    }
  );

  it.each(["spend", "income"] as const)(
    "leaves the other kind out of a list of one: %s",
    async (kind) => {
      const { householdId } = await addHousehold("a");
      await addTransactions(householdId, [
        ...many(2, "spend"),
        ...many(2, "income"),
      ]);

      await expect(readPages({ kind })).resolves.toStrictEqual([
        [`${kind}-1`, `${kind}-0`],
      ]);
    }
  );

  const row = fc.record({
    kind: fc.constantFrom(...TRANSACTION_KINDS),
    date: fc.constantFrom("2026-11-30", "2026-12-01", "2026-12-02"),
    createdAt: fc.integer({ min: 1, max: 3 }),
  });

  const filters = fc.record({
    kind: fc.constantFrom(undefined, ...TRANSACTION_KINDS),
    date: fc.constantFrom(undefined, "2026-12-01"),
  });

  test.prop([fc.array(row, { minLength: 40, maxLength: 160 }), filters], {
    numRuns: 20,
  })(
    "gives each transaction asked for once, newest first",
    async (found, filter) => {
      await resetTestDb();
      const { householdId } = await addHousehold("a");

      const rows = found.map((fields, index) => ({
        ...fields,
        id: `transaction-${index}`,
      }));

      await addTransactions(householdId, rows);

      const expected = rows
        .filter(({ kind }) => (filter.kind ?? kind) === kind)
        .filter(({ date }) => (filter.date ?? date) === date)
        .map(({ id, date, createdAt }) => ({
          id,
          key: `${date} ${createdAt} ${id}`,
        }))
        .toSorted((a, b) => (a.key < b.key ? 1 : -1))
        .map(({ id }) => id);

      const pages = await readPages(filter);

      expect(pages.flat()).toStrictEqual(expected);
    }
  );

  it("never gives another household's transactions, wherever a page starts", async () => {
    const { householdId } = await addHousehold("a");
    await addTransactions(householdId, many(3));
    await addHousehold("b");
    const after = { date: "2027-01-01", createdAt: 0, id: "x" };

    await expect(
      listTransactions({ data: { after: null } })
    ).resolves.toStrictEqual({ rows: [], next: null });
    await expect(listTransactions({ data: { after } })).resolves.toStrictEqual({
      rows: [],
      next: null,
    });
  });
});
