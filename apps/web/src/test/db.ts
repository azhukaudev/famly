/// <reference types="node" />
import { AsyncLocalStorage } from "node:async_hooks";
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import type { SQLInputValue } from "node:sqlite";
import { drizzle } from "drizzle-orm/sqlite-proxy";

// Drizzle needs every table, so the schema is imported as one object.
// oxlint-disable-next-line import/no-namespace
import * as schema from "#/db/schema.ts";

// A fresh in-memory SQLite per test, built from the real migration files, standing in for D1.

/** D1 refuses more bound values than this in one statement. */
const MAX_PARAMS = 100;
/** A Worker on the free plan may run this many statements per request. */
const MAX_BATCH = 50;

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
let interruption: { match: RegExp; action: () => void } | null = null;

/**
 * Runs `action` once, right before the next statement that matches: someone else changing the
 * data between the app's read and its write.
 */
export function beforeStatement(match: RegExp, action: () => void) {
  interruption = { match, action };
}

let gate: ((statements: Array<string>) => Promise<void>) | null = null;

/** Holds back every statement, or batch, until `next` lets it go. See orders.ts. */
export function holdStatements(next: typeof gate) {
  gate = next;
}

const readOnly = new AsyncLocalStorage<true>();

/** Runs `action` and fails any statement in it that changes data. */
export function withoutWrites<Output>(action: () => Output): Output {
  return readOnly.run(true, action);
}

function interrupt(sql: string) {
  if (interruption?.match.test(sql)) {
    const { action } = interruption;
    interruption = null;
    action();
  }
}

function query(sql: string, params: Array<unknown>, method: string) {
  if (readOnly.getStore() && !/^select\b/i.test(sql)) {
    throw new Error(`a GET server function can't change data: ${sql}`);
  }
  if (params.length > MAX_PARAMS) {
    throw new Error(`too many SQL variables: ${params.length} (D1 allows ${MAX_PARAMS})`);
  }
  interrupt(sql);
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
    return query(sql, params, method);
  },
  // Like D1, a batch is one transaction.
  async (queries) => {
    if (queries.length > MAX_BATCH) {
      throw new Error(`too many statements in one batch: ${queries.length} (max ${MAX_BATCH})`);
    }
    await gate?.(queries.map((item) => item.sql));
    // Nobody else can change data during a transaction, only before it.
    for (const item of queries) {
      interrupt(item.sql);
    }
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
export function resetTestDb() {
  interruption = null;
  gate = null;
  sqlite.close();
  sqlite = build();
}

/** Plain SQL for setting up and checking rows, outside the app's code. */
export function sql(text: string, ...params: Array<SQLInputValue>) {
  return sqlite.prepare(text).all(...params);
}
