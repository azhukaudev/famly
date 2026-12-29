import { createFileRoute } from "@tanstack/react-router";

import { currentBillsQuery } from "#/features/bills";
import {
  budgetsQuery,
  monthSummaryQuery,
  OverviewPage,
  spendHeatmapQuery,
} from "#/features/overview";
import { suggestedPeriodQuery } from "#/features/periods";
import { ignoreError } from "#/lib/errors.ts";

export const Route = createFileRoute("/_app/")({
  loader: async ({ context }) =>
    await Promise.all([
      context.queryClient.query({ ...monthSummaryQuery, staleTime: "static" }),
      context.queryClient.query({ ...budgetsQuery, staleTime: "static" }),
      context.queryClient.query({ ...spendHeatmapQuery, staleTime: "static" }),
      context.queryClient.query({ ...currentBillsQuery, staleTime: "static" }),
      context.queryClient.query(suggestedPeriodQuery).catch(ignoreError),
    ]),
  head: () => ({ meta: [{ title: "Overview · Famly" }] }),
  component: OverviewPage,
});
