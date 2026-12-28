/// <reference types="node" />
import { once } from "node:events";
import { readdirSync, readFileSync } from "node:fs";
import { createServer } from "node:net";
import { Miniflare } from "miniflare";
import { z } from "zod";

// Runs the built app, as Cloudflare would, on an empty in-memory database.

const app = new URL("../", import.meta.url);
const output = new URL(".cloudflare/output/v1/workers/default/", app);
const read = (path: string, base: URL) => readFileSync(new URL(path, base), "utf8");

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

export type Rows = ReadonlyArray<readonly [table: string, row: Record<string, string | number>]>;

/** A port nobody uses, so runs side by side don't clash. */
async function freePort() {
  const server = createServer().listen(0);
  await once(server, "listening");
  const address = server.address();
  server.close();
  await once(server, "close");
  if (address === null || typeof address === "string") {
    throw new Error("Found no free port.");
  }
  return address.port;
}

async function migrate(db: Database) {
  const folder = new URL("drizzle/", app);
  const files = readdirSync(folder).filter((name) => name.endsWith(".sql"));
  const statements = files
    .sort()
    .flatMap((file) => read(file, folder).split("--> statement-breakpoint"));
  await db.batch(statements.map((statement) => db.prepare(statement)));
}

/** Adds rows straight to the database, to start from. */
async function insert(db: Database, rows: Rows) {
  await db.batch(
    rows.map(([table, row]) => {
      const columns = Object.keys(row);
      const values = columns.map(() => "?").join(", ");
      return db
        .prepare(`insert into ${table} (${columns.join(", ")}) values (${values})`)
        .bind(...Object.values(row));
    }),
  );
}

/** Gives a user a new, empty EUR family, and returns its id. */
export async function addFamily(app: App, userId: string) {
  const id = crypto.randomUUID();
  const invite_code = id.slice(0, 8).toUpperCase();
  await app.insert([
    ["family", { id, name: "Test family", currency: "EUR", invite_code }],
    ["family_member", { user_id: userId, family_id: id }],
  ]);
  return id;
}

export type App = Awaited<ReturnType<typeof startApp>>;

/** `onLog` gets what the app logs, instead of the terminal. */
export async function startApp({ onLog }: { onLog?: (text: string) => void } = {}) {
  const port = await freePort();
  const url = `http://localhost:${port}`;
  const bundle = new URL("bundle/", output);
  const config = workerConfig.parse(JSON.parse(read("worker.config.json", output)));
  const files = readdirSync(bundle, { recursive: true, encoding: "utf8" });
  const server = new Miniflare({
    host: "localhost",
    port,
    handleStructuredLogs: onLog && (({ message }) => onLog(message)),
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
                .map((file) => [file, { type: "esm" as const, contents: read(file, bundle) }]),
            ),
          },
          assets: { directory: new URL("assets/", output).pathname, hasUserWorker: true },
          env: {
            ...config.env,
            DB: { type: "d1", id: "e2e" },
            BETTER_AUTH_URL: { type: "text", value: url },
            BETTER_AUTH_SECRET: { type: "text", value: crypto.randomUUID() },
          },
        },
        // Lets each test come from its own address, see fixtures.ts.
        dev: { stripCfConnectingIp: false },
      },
    ],
  });
  const db = await server.getD1Database("DB");
  await migrate(db);
  return {
    url,
    db,
    insert: (rows: Rows) => insert(db, rows),
    stop: () => server.dispose(),
  };
}
