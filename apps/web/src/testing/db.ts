/// <reference types="node" />
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import type { SQLInputValue } from "node:sqlite";

import { drizzle } from "drizzle-orm/sqlite-proxy";

import { schema } from "#/db/tables.ts";

import { forgetInterruption, prepareToRun } from "./statements.ts";

export { beforeStatement } from "./statements.ts";

const MAX_PARAMS = 100;

const migrations = new URL("../../drizzle/", import.meta.url);

const build = () => {
  const next = new DatabaseSync(":memory:");
  next.exec("PRAGMA foreign_keys = ON");
  const files = readdirSync(migrations).filter((name) => name.endsWith(".sql"));

  for (const file of files.toSorted()) {
    next.exec(readFileSync(new URL(file, migrations), "utf-8"));
  }

  return next;
};

let sqlite = build();

let gate: ((statements: string[]) => Promise<void>) | null = null;

/** Holds back every statement, or batch, until `next` lets it go. See orders.ts. */
export const holdStatements = (next: typeof gate) => {
  gate = next;
};

const query = (sql: string, params: unknown[], method: string) => {
  if (params.length > MAX_PARAMS) {
    throw new Error(
      `too many SQL variables: ${params.length} (D1 allows ${MAX_PARAMS})`
    );
  }

  const statement = sqlite.prepare(sql);
  statement.setReturnArrays(true);
  const values = params.filter(isInput);

  if (values.length < params.length) {
    throw new Error("SQLite can bind only text, numbers and null");
  }

  if (method === "run") {
    statement.run(...values);

    return { rows: [] };
  }

  if (method === "get") {
    const row = statement.get(...values);

    return { rows: isRow(row) ? row : [] };
  }

  return { rows: statement.all(...values) };
};

const isRow = (row: unknown): row is unknown[] => Array.isArray(row);

const isInput = (value: unknown): value is SQLInputValue =>
  value === null ||
  typeof value === "string" ||
  typeof value === "number" ||
  typeof value === "bigint";

/**
 * Takes the place of the app's `db`. A fresh in-memory SQLite, built from the real migration files.
 * In the Workers runtime, db.workers.ts takes the place of this file.
 */
export const db = drizzle(
  async (sql, params, method) => {
    await gate?.([sql]);
    await prepareToRun([sql]);

    return query(sql, params, method);
  },
  async (queries) => {
    const statements = queries.map((item) => item.sql);
    await gate?.(statements);
    await prepareToRun(statements);
    sqlite.exec("BEGIN");

    try {
      const results = queries.map((item) =>
        query(item.sql, item.params, item.method)
      );

      sqlite.exec("COMMIT");

      return results;
    } catch (error) {
      sqlite.exec("ROLLBACK");
      throw error;
    }
  },
  { schema }
);

/** Starts over with an empty database. */
export const resetTestDb = async () => {
  forgetInterruption();
  gate = null;
  sqlite.close();
  sqlite = await Promise.resolve(build());
};

/** Plain SQL for setting up and checking rows, outside the app's code. */
export const sql = async (text: string, ...params: SQLInputValue[]) =>
  await Promise.resolve(
    sqlite
      .prepare(text)
      .all(...params)
      .map((row) => ({ ...row }))
  );
