import type { z } from "zod";

// Stands in for TanStack Start's createServerFn in tests: a server function checks its input
// with its real schema and runs its handler. No request, no middleware.
function builder(schema?: z.ZodType) {
  return {
    validator: (next: z.ZodType) => builder(next),
    handler:
      <Output>(fn: (input: { data: unknown }) => Promise<Output>) =>
      async (input?: { data?: unknown }): Promise<Output> =>
        fn({ data: schema ? schema.parse(input?.data) : input?.data }),
  };
}

export function createServerFn() {
  return builder();
}
