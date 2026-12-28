/// <reference types="@cloudflare/vitest-plugin/types" />
import { applyD1Migrations, reset } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { inject } from "vite-plus/test";

// Drizzle needs every table, so the schema is imported as one object.
// oxlint-disable-next-line import/no-namespace
import * as schema from "#/db/schema.ts";

import { forgetInterruption, prepareToRun } from "./statements.ts";

// The test database in the Workers runtime: a real local D1. The `workers` project uses this file
// in place of db.ts, so both export the same things.

export { beforeStatement } from "./statements.ts";

/** The part of a D1 statement that Drizzle uses, with `prepareToRun` before each run. */
class WatchedStatement {
  readonly text: string;
  readonly original: D1PreparedStatement;

  constructor(text: string, original: D1PreparedStatement) {
    this.text = text;
    this.original = original;
  }

  bind(...values: Array<unknown>) {
    return new WatchedStatement(this.text, this.original.bind(...values));
  }

  async all() {
    await prepareToRun([this.text]);
    return this.original.all();
  }

  async raw() {
    await prepareToRun([this.text]);
    return this.original.raw();
  }

  async run() {
    await prepareToRun([this.text]);
    return this.original.run();
  }
}

const watched = {
  prepare: (text: string) => new WatchedStatement(text, env.DB.prepare(text)),
  batch: async (statements: Array<WatchedStatement>) => {
    await prepareToRun(statements.map(({ text }) => text));
    return env.DB.batch(statements.map(({ original }) => original));
  },
};

/** The app's database, where Drizzle finds only the calls in `watched`. */
const client = new Proxy(env.DB, {
  get: (_, name) => (name === "prepare" || name === "batch" ? watched[name] : undefined),
});

export const testDb = drizzle(client, { schema });

/** Starts over with an empty database. */
export async function resetTestDb() {
  forgetInterruption();
  await reset();
  await applyD1Migrations(env.DB, inject("migrations"));
}

/** Plain SQL for setting up and checking rows, outside the app's code. */
export async function sql(text: string, ...params: Array<unknown>) {
  const { results } = await env.DB.prepare(text)
    .bind(...params)
    .all();
  return results;
}
