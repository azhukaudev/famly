import { createFileRoute } from "@tanstack/react-router";

import { periodsQuery, suggestedPeriodQuery, PeriodsPage } from "#/features/periods";

export const Route = createFileRoute("/_app/periods/")({
  head: () => ({ meta: [{ title: "Periods · Famly" }] }),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(periodsQuery),
      context.queryClient.prefetchQuery(suggestedPeriodQuery),
    ]),
  component: PeriodsPage,
});
