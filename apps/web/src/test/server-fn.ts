import type { z } from "zod";

import { withoutWrites } from "./statements.ts";

// Stands in for TanStack Start's createServerFn in tests: a server function checks its input
// with its real schema and runs its handler. No request, no middleware. Only a POST may change
// data: a GET can be repeated, cached or triggered by a link.
function builder(method: string, schema?: z.ZodType) {
  return {
    validator: (next: z.ZodType) => builder(method, next),
    handler:
      <Output>(fn: (input: { data: unknown }) => Promise<Output>) =>
      async (input?: { data?: unknown }): Promise<Output> => {
        const run = async () => fn({ data: schema ? schema.parse(input?.data) : input?.data });
        return method === "POST" ? run() : withoutWrites(run);
      },
  };
}

export function createServerFn({ method = "GET" }: { method?: string } = {}) {
  return builder(method);
}
