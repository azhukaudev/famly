import { createFileRoute } from "@tanstack/react-router";

import { periodsQuery, suggestedPeriodQuery, PeriodsPage } from "#/features/periods";

export const Route = createFileRoute("/_app/periods/")({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.query({ ...periodsQuery, staleTime: "static" }),
      context.queryClient.query(suggestedPeriodQuery).catch(() => {}),
    ]),
  head: () => ({ meta: [{ title: "Periods · Famly" }] }),
  component: PeriodsPage,
});
