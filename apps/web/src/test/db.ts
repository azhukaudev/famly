/// <reference types="node" />
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import type { SQLInputValue } from "node:sqlite";
import { drizzle } from "drizzle-orm/sqlite-proxy";

// Drizzle needs every table, so the schema is imported as one object.
// oxlint-disable-next-line import/no-namespace
import * as schema from "#/db/schema.ts";

import { forgetInterruption, prepareToRun } from "./statements.ts";

// A fresh in-memory SQLite per test, built from the real migration files, standing in for D1 in
// Node. In the Workers runtime, db.workers.ts takes its place.

export { beforeStatement } from "./statements.ts";

/** D1 refuses more bound values than this in one statement. */
const MAX_PARAMS = 100;

const migrations = new URL("../../drizzle/", import.meta.url);

function build() {
  const next = new DatabaseSync(":memory:");
  // D1 always checks foreign keys.
  next.exec("PRAGMA foreign_keys = ON");
  const files = readdirSync(migrations).filter((name) => name.endsWith(".sql"));
  for (const file of files.sort()) {
    next.exec(readFileSync(new URL(file, migrations), "utf8"));
  }
  return next;
}

let sqlite = build();

let gate: ((statements: Array<string>) => Promise<void>) | null = null;

/** Holds back every statement, or batch, until `next` lets it go. See orders.ts. */
export function holdStatements(next: typeof gate) {
  gate = next;
}

function query(sql: string, params: Array<unknown>, method: string) {
  if (params.length > MAX_PARAMS) {
    throw new Error(`too many SQL variables: ${params.length} (D1 allows ${MAX_PARAMS})`);
  }
  const statement = sqlite.prepare(sql);
  // Drizzle's proxy driver reads each row as an array of column values.
  statement.setReturnArrays(true);
  const values = params.map(toInput);
  if (method === "run") {
    statement.run(...values);
    return { rows: [] };
  }
  if (method === "get") {
    return { rows: columns(statement.get(...values)) };
  }
  return { rows: statement.all(...values).map(columns) };
}

function toInput(value: unknown): SQLInputValue {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "bigint"
  ) {
    return value;
  }
  throw new Error(`can't bind a ${typeof value} in SQLite`);
}

function columns(row: unknown): Array<unknown> {
  return Array.isArray(row) ? row : [];
}

export const testDb = drizzle(
  async (sql, params, method) => {
    await gate?.([sql]);
    await prepareToRun([sql]);
    return query(sql, params, method);
  },
  // Like D1, a batch is one transaction.
  async (queries) => {
    const statements = queries.map((item) => item.sql);
    await gate?.(statements);
    await prepareToRun(statements);
    sqlite.exec("BEGIN");
    try {
      const results = queries.map((item) => query(item.sql, item.params, item.method));
      sqlite.exec("COMMIT");
      return results;
    } catch (error) {
      sqlite.exec("ROLLBACK");
      throw error;
    }
  },
  { schema },
);

/** Starts over with an empty database. */
export async function resetTestDb() {
  forgetInterruption();
  gate = null;
  sqlite.close();
  sqlite = build();
}

/** Plain SQL for setting up and checking rows, outside the app's code. */
export async function sql(text: string, ...params: Array<SQLInputValue>) {
  return sqlite.prepare(text).all(...params);
}
