import { fc, test } from "@fast-check/vitest";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { resetTestDb, sql } from "#/test/db.ts";
import { addFamily } from "#/test/seed.ts";

import { listSpends } from "./api.ts";

vi.mock("@tanstack/react-start", async () => import("#/test/server-fn.ts"));
vi.mock("@tanstack/react-start/server", () => ({ getRequestHeaders: () => new Headers() }));
vi.mock("#/db/index.ts", async () => ({ db: (await import("#/test/db.ts")).testDb }));
vi.mock("#/features/auth/auth.ts", async () => import("#/test/session.ts"));

type Row = { id: string; date: string; createdAt: number };

async function addSpends(familyId: string, rows: Array<Row>) {
  await sql(
    `insert into spend (id, family_id, amount, date, created_at)
     select value ->> 'id', ?, 100, value ->> 'date', value ->> 'createdAt' from json_each(?)`,
    familyId,
    JSON.stringify(rows),
  );
}

/** The ids on each page, as someone who keeps choosing "Show more" gets them. */
async function readPages(date?: string) {
  const pages: Array<Array<string>> = [];
  let after: Awaited<ReturnType<typeof listSpends>>["next"] = null;
  do {
    const { rows, next } = await listSpends({ data: { after, date } });
    pages.push(rows.map(({ id }) => id));
    after = next;
  } while (after !== null);
  return pages;
}

const many = (count: number): Array<Row> =>
  Array.from({ length: count }, (_, index) => ({
    id: `spend-${index}`,
    date: "2026-12-01",
    createdAt: index,
  }));

beforeEach(async () => {
  await resetTestDb();
});

describe("reading spends page by page", () => {
  it.each([
    { count: 0, sizes: [0] },
    { count: 50, sizes: [50] },
    { count: 51, sizes: [50, 1] },
    { count: 101, sizes: [50, 50, 1] },
  ])("gives $count spends as pages of $sizes", async ({ count, sizes }) => {
    const { familyId } = await addFamily("a");
    await addSpends(familyId, many(count));
    expect((await readPages()).map((ids) => ids.length)).toEqual(sizes);
  });

  // Few days and times, so many spends share both and only the id tells them apart.
  const row = fc.record({
    date: fc.constantFrom("2026-11-30", "2026-12-01", "2026-12-02"),
    createdAt: fc.integer({ min: 1, max: 3 }),
  });

  test.prop([fc.array(row, { minLength: 40, maxLength: 160 }), fc.boolean()], { numRuns: 20 })(
    "gives each spend once, newest first",
    async (found, oneDay) => {
      await resetTestDb();
      const { familyId } = await addFamily("a");
      const rows = found.map((fields, index) => ({ ...fields, id: `spend-${index}` }));
      await addSpends(familyId, rows);

      const date = oneDay ? "2026-12-01" : undefined;
      const expected = rows
        .filter((spend) => date === undefined || spend.date === date)
        .map((spend) => ({ id: spend.id, key: `${spend.date} ${spend.createdAt} ${spend.id}` }))
        .sort((a, b) => (a.key < b.key ? 1 : -1))
        .map(({ id }) => id);
      expect((await readPages(date)).flat()).toEqual(expected);
    },
  );

  it("never gives another family's spends, wherever a page starts", async () => {
    const { familyId } = await addFamily("a");
    await addSpends(familyId, many(3));
    await addFamily("b");
    const after = { date: "2027-01-01", createdAt: 0, id: "x" };
    expect(await listSpends({ data: { after: null } })).toEqual({ rows: [], next: null });
    expect(await listSpends({ data: { after } })).toEqual({ rows: [], next: null });
  });
});
