import { createFileRoute } from "@tanstack/react-router";

import { incomesQuery, IncomesPage } from "#/features/incomes";

export const Route = createFileRoute("/_app/incomes")({
  head: () => ({ meta: [{ title: "Incomes · Famly" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(incomesQuery),
  component: IncomesPage,
});
