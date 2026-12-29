/// <reference types="node" />
import { once } from "node:events";
import { readdirSync, readFileSync } from "node:fs";
import { createServer } from "node:net";

import { Miniflare } from "miniflare";
import { z } from "zod";

const app = new URL("../", import.meta.url);
const output = new URL(".cloudflare/output/v1/workers/default/", app);

const read = (path: string, base: URL) =>
  readFileSync(new URL(path, base), "utf-8");

const limiter = z.object({
  type: z.literal("rate-limit"),
  namespace: z.string(),
  simple: z.object({ limit: z.number(), period: z.literal([10, 60]) }),
});

const workerConfig = z.object({
  compatibilityDate: z.string(),
  compatibilityFlags: z.array(z.string()),
  env: z.object({ AUTH_LIMITER: limiter, JOIN_LIMITER: limiter }),
});

type Database = Awaited<ReturnType<Miniflare["getD1Database"]>>;

export type Rows = readonly (readonly [
  table: string,
  row: Record<string, string | number>,
])[];

const freePort = async () => {
  const server = createServer().listen(0);
  await once(server, "listening");
  const address = server.address();
  server.close();
  await once(server, "close");

  return z.object({ port: z.number() }).parse(address).port;
};

const migrate = async (db: Database) => {
  const folder = new URL("drizzle/", app);
  const files = readdirSync(folder).filter((name) => name.endsWith(".sql"));

  const statements = files
    .toSorted()
    .flatMap((file) => read(file, folder).split("--> statement-breakpoint"));

  await db.batch(statements.map((statement) => db.prepare(statement)));
};

const insert = async (db: Database, rows: Rows) => {
  await db.batch(
    rows.map(([table, row]) => {
      const columns = Object.keys(row);
      const values = columns.map(() => "?").join(", ");

      return db
        .prepare(
          `insert into "${table}" (${columns.join(", ")}) values (${values})`
        )
        .bind(...Object.values(row));
    })
  );
};

/** Puts a user in a new, empty household, and returns its id. It opens next. */
export const addHousehold = async (
  running: App,
  userId: string,
  { name = "Test household", currency = "EUR" } = {}
) => {
  const householdId = crypto.randomUUID();
  await running.insert([
    [
      "household",
      {
        name,
        currency,
        id: householdId,
        invite_code: householdId.slice(0, 8).toUpperCase(),
      },
    ],
    ["household_member", { user_id: userId, household_id: householdId }],
  ]);

  return householdId;
};

export type App = Awaited<ReturnType<typeof startApp>>;

/** `onLog` gets what the app logs, instead of the terminal. */
export const startApp = async ({
  onLog,
}: { onLog?: (text: string) => void } = {}) => {
  const port = await freePort();
  const url = `http://localhost:${port}`;
  const bundle = new URL("bundle/", output);

  const config = workerConfig.parse(
    JSON.parse(read("worker.config.json", output))
  );

  const files = readdirSync(bundle, { recursive: true, encoding: "utf-8" });

  const server = new Miniflare({
    port,
    host: "localhost",
    handleStructuredLogs:
      onLog &&
      (({ message }) => {
        onLog(message);
      }),
    workers: [
      {
        config: {
          name: "famly",
          ...config,
          manifest: {
            mainModule: "index.js",
            modules: Object.fromEntries(
              files
                .filter((file) => file.endsWith(".js"))
                .map((file) => [
                  file,
                  { type: "esm" as const, contents: read(file, bundle) },
                ])
            ),
          },
          assets: {
            directory: new URL("assets/", output).pathname,
            hasUserWorker: true,
          },
          env: {
            ...config.env,
            DB: { type: "d1", id: "e2e" },
            BETTER_AUTH_URL: { type: "text", value: url },
            BETTER_AUTH_SECRET: { type: "text", value: crypto.randomUUID() },
          },
        },
        dev: { stripCfConnectingIp: false },
      },
    ],
  });

  const db = await server.getD1Database("DB");
  await migrate(db);

  return {
    url,
    db,
    insert: async (rows: Rows) => {
      await insert(db, rows);
    },
    stop: async () => {
      await server.dispose();
    },
  };
};
