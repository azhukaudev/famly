import { createFileRoute } from "@tanstack/react-router";

import { periodDisplayName, periodQuery, PeriodPage } from "#/features/periods";

export const Route = createFileRoute("/_app/periods/$periodId")({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(periodQuery(params.periodId)),
  head: ({ loaderData }) => ({
    meta: [
      {
        title: `${loaderData ? periodDisplayName(loaderData.period) : "Period not found"} · Famly`,
      },
    ],
  }),
  component: PeriodPage,
});
