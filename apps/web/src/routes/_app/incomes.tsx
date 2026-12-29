import { createFileRoute } from "@tanstack/react-router";

import { incomesQuery, IncomesPage } from "#/features/incomes";

export const Route = createFileRoute("/_app/incomes")({
  loader: async ({ context }) =>
    await context.queryClient.infiniteQuery({
      ...incomesQuery,
      staleTime: "static",
    }),
  head: () => ({ meta: [{ title: "Incomes · Famly" }] }),
  component: IncomesPage,
});
