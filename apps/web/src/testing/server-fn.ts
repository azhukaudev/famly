import type { z } from "zod";

import { withoutWrites } from "./statements.ts";

const builder = (method: string, schema?: z.ZodType) => ({
  validator: (next: z.ZodType) => builder(method, next),
  handler:
    <Output>(fn: (input: { data: unknown }) => Promise<Output>) =>
    async (input?: { data?: unknown }) => {
      const run = async () =>
        await fn({ data: schema ? schema.parse(input?.data) : input?.data });

      return method === "POST" ? await run() : await withoutWrites(run);
    },
});

export const createServerFn = ({ method = "GET" }: { method?: string } = {}) =>
  builder(method);
