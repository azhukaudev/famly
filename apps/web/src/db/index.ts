import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";

// Drizzle needs every table, so the schema is imported as one object.
// oxlint-disable-next-line import/no-namespace
import * as schema from "./schema.ts";

export const db = drizzle(env.DB, { schema });
