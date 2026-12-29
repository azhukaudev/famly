import { fc, test } from "@fast-check/vitest";
import { beforeEach, describe, expect, it } from "vite-plus/test";

import type { Cursor } from "#/db/pages.ts";
import { resetTestDb, sql } from "#/testing/db.ts";
import { addHousehold } from "#/testing/seed.ts";

import { listSpends } from "./api.ts";

interface Row {
  id: string;
  date: string;
  createdAt: number;
}

const addSpends = async (householdId: string, rows: Row[]) => {
  await sql(
    `insert into spend (id, household_id, amount, date, created_at)
     select value ->> 'id', ?, 100, value ->> 'date', value ->> 'createdAt' from json_each(?)`,
    householdId,
    JSON.stringify(rows)
  );
};

const readPages = async (
  date?: string,
  after: Cursor | null = null
): Promise<string[][]> => {
  const { rows, next } = await listSpends({ data: { after, date } });
  const ids = rows.map(({ id }) => id);

  return next === null ? [ids] : [ids, ...(await readPages(date, next))];
};

const many = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    id: `spend-${index}`,
    date: "2026-12-01",
    createdAt: index,
  }));

describe("reading spends page by page", () => {
  beforeEach(async () => {
    await resetTestDb();
  });

  it.each([
    { count: 0, sizes: [0] },
    { count: 50, sizes: [50] },
    { count: 51, sizes: [50, 1] },
    { count: 101, sizes: [50, 50, 1] },
  ])("gives $count spends as pages of $sizes", async ({ count, sizes }) => {
    const { householdId } = await addHousehold("a");
    await addSpends(householdId, many(count));

    const pages = await readPages();

    expect(pages.map((ids) => ids.length)).toStrictEqual(sizes);
  });

  const row = fc.record({
    date: fc.constantFrom("2026-11-30", "2026-12-01", "2026-12-02"),
    createdAt: fc.integer({ min: 1, max: 3 }),
  });

  test.prop([fc.array(row, { minLength: 40, maxLength: 160 }), fc.boolean()], {
    numRuns: 20,
  })("gives each spend once, newest first", async (found, oneDay) => {
    await resetTestDb();
    const { householdId } = await addHousehold("a");

    const rows = found.map((fields, index) => ({
      ...fields,
      id: `spend-${index}`,
    }));

    await addSpends(householdId, rows);

    const date = oneDay ? "2026-12-01" : undefined;

    const expected = rows
      .filter((spend) => date === undefined || spend.date === date)
      .map((spend) => ({
        id: spend.id,
        key: `${spend.date} ${spend.createdAt} ${spend.id}`,
      }))
      .toSorted((a, b) => (a.key < b.key ? 1 : -1))
      .map(({ id }) => id);

    const pages = await readPages(date);

    expect(pages.flat()).toStrictEqual(expected);
  });

  it("never gives another household's spends, wherever a page starts", async () => {
    const { householdId } = await addHousehold("a");
    await addSpends(householdId, many(3));
    await addHousehold("b");
    const after = { date: "2027-01-01", createdAt: 0, id: "x" };

    await expect(listSpends({ data: { after: null } })).resolves.toStrictEqual({
      rows: [],
      next: null,
    });
    await expect(listSpends({ data: { after } })).resolves.toStrictEqual({
      rows: [],
      next: null,
    });
  });
});
