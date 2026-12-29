import { createFileRoute } from "@tanstack/react-router";

import { periodBillsQuery } from "#/features/bills";
import { periodDisplayName, periodQuery, PeriodPage } from "#/features/periods";

export const Route = createFileRoute("/_app/periods/$periodId")({
  loader: async ({ context, params }) => {
    const [period] = await Promise.all([
      context.queryClient.query({
        ...periodQuery(params.periodId),
        staleTime: "static",
      }),
      context.queryClient.query({
        ...periodBillsQuery(params.periodId),
        staleTime: "static",
      }),
    ]);

    return period;
  },
  head: ({ loaderData }) => ({
    meta: [
      {
        title: `${loaderData ? periodDisplayName(loaderData.period) : "Period not found"} · Famly`,
      },
    ],
  }),
  component: PeriodPage,
});
