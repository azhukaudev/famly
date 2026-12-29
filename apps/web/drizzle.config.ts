import { defineConfig } from "drizzle-kit";

/**
 * Drizzle only generates SQL migrations here. Wrangler applies them to D1: `vp run db:migrate`
 * (local) or `vp run db:migrate:remote`.
 */
export default defineConfig({
  out: "./drizzle",
  schema: ["./src/db/auth-schema.ts", "./src/db/schema.ts"],
  dialect: "sqlite",
});
