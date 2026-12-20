import { createFileRoute } from "@tanstack/react-router";

import { suggestedPeriodQuery } from "#/features/periods";
import { budgetsQuery, monthSummaryQuery, OverviewPage } from "#/features/overview";

export const Route = createFileRoute("/_app/")({
  head: () => ({ meta: [{ title: "Overview · Famly" }] }),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(monthSummaryQuery),
      context.queryClient.ensureQueryData(budgetsQuery),
      context.queryClient.prefetchQuery(suggestedPeriodQuery),
    ]),
  component: OverviewPage,
});
