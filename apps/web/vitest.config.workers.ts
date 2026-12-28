import { fileURLToPath } from "node:url";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vite-plus";

import cloudflare from "./cloudflare.config.ts";

const migrations = await readD1Migrations(fileURLToPath(new URL("drizzle", import.meta.url)));

declare module "vite-plus/test" {
  interface ProvidedContext {
    migrations: typeof migrations;
  }
}

const { worker } = cloudflare({ mode: "test", isPreview: false });
const { compatibilityDate, compatibilityFlags } = worker;

// Database tests (*.db.test.ts) run in the Workers runtime, on a real local D1. They get only the
// database: no secrets and none of the app's other bindings.
export default defineConfig({
  plugins: [
    cloudflareTest({ miniflare: { compatibilityDate, compatibilityFlags, d1Databases: ["DB"] } }),
  ],
  resolve: {
    alias: {
      "#/test/db.ts": fileURLToPath(new URL("src/test/db.workers.ts", import.meta.url)),
    },
  },
  test: {
    name: "workers",
    include: ["src/**/*.db.test.ts"],
    provide: { migrations },
  },
});
