import { createFileRoute } from "@tanstack/react-router";

import { periodDisplayName, periodQuery, PeriodPage } from "#/features/periods";
import { periodBillsQuery } from "#/features/bills";

export const Route = createFileRoute("/_app/periods/$periodId")({
  loader: async ({ context, params }) => {
    const [period] = await Promise.all([
      context.queryClient.query({ ...periodQuery(params.periodId), staleTime: "static" }),
      context.queryClient.query({ ...periodBillsQuery(params.periodId), staleTime: "static" }),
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
