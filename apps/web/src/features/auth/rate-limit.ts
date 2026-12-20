import { sql } from "drizzle-orm";

import { db } from "#/db/index.ts";
import { rateLimit } from "#/db/schema.ts";

/**
 * Counts one try for `key` and says whether it is allowed. Every try restarts the window,
 * so steady retrying stays blocked. Shares Better Auth's table; keys must not look like
 * "ip|/path". Keep windows at 60 seconds or less: Better Auth prunes older rows.
 */
export async function consumeRateLimit(
  key: string,
  { max, windowSeconds }: { max: number; windowSeconds: number },
): Promise<boolean> {
  const now = Date.now();
  const windowStart = now - windowSeconds * 1000;
  const [row] = await db
    .insert(rateLimit)
    .values({ id: crypto.randomUUID(), key, count: 1, lastRequest: now })
    .onConflictDoUpdate({
      target: rateLimit.key,
      set: {
        count: sql`case when ${rateLimit.lastRequest} <= ${windowStart} then 1 else ${rateLimit.count} + 1 end`,
        lastRequest: now,
      },
    })
    .returning({ count: rateLimit.count });
  return row !== undefined && row.count <= max;
}
