import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";

import { schema } from "./tables.ts";

export const db = drizzle(env.DB, { schema });
