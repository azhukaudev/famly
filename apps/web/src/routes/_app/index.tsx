import { createFileRoute } from "@tanstack/react-router";

import { suggestedPeriodQuery } from "#/features/periods";
import { currentBillsQuery } from "#/features/bills";
import {
  budgetsQuery,
  monthSummaryQuery,
  OverviewPage,
  spendHeatmapQuery,
} from "#/features/overview";

export const Route = createFileRoute("/_app/")({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.query({ ...monthSummaryQuery, staleTime: "static" }),
      context.queryClient.query({ ...budgetsQuery, staleTime: "static" }),
      context.queryClient.query({ ...spendHeatmapQuery, staleTime: "static" }),
      context.queryClient.query({ ...currentBillsQuery, staleTime: "static" }),
      context.queryClient.query(suggestedPeriodQuery).catch(() => {}),
    ]),
  head: () => ({ meta: [{ title: "Overview · Famly" }] }),
  component: OverviewPage,
});
