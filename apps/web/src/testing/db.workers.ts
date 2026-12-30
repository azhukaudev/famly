/// <reference types="@cloudflare/vitest-plugin/types" />
import { applyD1Migrations, reset } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { inject } from "vite-plus/test";

import { schema } from "#/db/tables.ts";

import { forgetInterruption, isBefore, prepareToRun } from "./statements.ts";

export { beforeStatement } from "./statements.ts";

class WatchedStatement {
  readonly text: string;
  readonly original: D1PreparedStatement;

  constructor(text: string, original: D1PreparedStatement) {
    this.text = text;
    this.original = original;
  }

  bind(...values: unknown[]) {
    return new WatchedStatement(this.text, this.original.bind(...values));
  }

  async all() {
    await prepareToRun([this.text]);

    return await this.original.all();
  }

  async raw() {
    await prepareToRun([this.text]);

    return await this.original.raw();
  }

  async run() {
    await prepareToRun([this.text]);

    return await this.original.run();
  }
}

const watched = {
  prepare: (text: string) => new WatchedStatement(text, env.DB.prepare(text)),
  batch: async (statements: WatchedStatement[]) => {
    await prepareToRun(statements.map(({ text }) => text));

    return await env.DB.batch(statements.map(({ original }) => original));
  },
};

const client = new Proxy(env.DB, {
  get: (_, name) =>
    name === "prepare" || name === "batch" ? watched[name] : undefined,
});

/**
 * Takes the place of the app's `db`. A real local D1. The `workers` project uses this file in place
 * of db.ts, so both export the same things.
 */
export const db = drizzle(client, { schema });

/** Runs the migrations that this database doesn't have yet, stopping right before `before`. */
export const finishMigrations = async (before?: string) => {
  await applyD1Migrations(
    env.DB,
    inject("migrations").filter(({ name }) => isBefore(name, before))
  );
};

/**
 * Starts over with an empty database. Give it a migration to stop right before that one, to add rows
 * that `finishMigrations` then moves.
 */
export const resetTestDb = async (before?: string) => {
  forgetInterruption();
  await reset();
  await finishMigrations(before);
};

/** Plain SQL for setting up and checking rows, outside the app's code. */
export const sql = async (text: string, ...params: unknown[]) => {
  const { results } = await env.DB.prepare(text)
    .bind(...params)
    .all();

  return results;
};
