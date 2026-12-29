import { desc, sql } from "drizzle-orm";
import type { SQLiteColumn } from "drizzle-orm/sqlite-core";
import { z } from "zod";

const PAGE_SIZE = 50;

/** One more than a page shows, to know if there is another page. */
export const PAGE_LIMIT = PAGE_SIZE + 1;

const cursor = z.object({
  date: z.iso.date(),
  createdAt: z.int(),
  id: z.string(),
});

export type Cursor = z.infer<typeof cursor>;

export const pageInput = z.object({ after: cursor.nullable() });

type Dated = Record<keyof Cursor, SQLiteColumn>;

/** The id settles the order of rows that were saved in the same millisecond. */
export const newestFirst = (table: Dated) => [
  desc(table.date),
  desc(table.createdAt),
  desc(table.id),
];

export const isAfter = (table: Dated, after: Cursor | null) =>
  after === null
    ? undefined
    : sql`(${table.date}, ${table.createdAt}, ${table.id}) < (${after.date}, ${after.createdAt}, ${after.id})`;

export const toPage = <
  Row extends { date: string; createdAt: Date; id: string },
>(
  found: Row[]
) => {
  const rows = found.slice(0, PAGE_SIZE);
  const last = rows.at(-1);

  const next: Cursor | null =
    last && found.length > PAGE_SIZE
      ? { date: last.date, createdAt: last.createdAt.getTime(), id: last.id }
      : null;

  return { rows, next };
};
