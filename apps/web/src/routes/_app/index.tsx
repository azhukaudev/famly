import { createFileRoute } from "@tanstack/react-router";

import { currentBillsQuery } from "#/features/bills";
import { suggestedBudgetQuery } from "#/features/budgets";
import {
  limitsQuery,
  monthSummaryQuery,
  OverviewPage,
  spendHeatmapQuery,
} from "#/features/overview";
import { ignoreError } from "#/lib/errors.ts";

export const Route = createFileRoute("/_app/")({
  loader: async ({ context }) =>
    await Promise.all([
      context.queryClient.query({ ...monthSummaryQuery, staleTime: "static" }),
      context.queryClient.query({ ...limitsQuery, staleTime: "static" }),
      context.queryClient.query({ ...spendHeatmapQuery, staleTime: "static" }),
      context.queryClient.query({ ...currentBillsQuery, staleTime: "static" }),
      context.queryClient.query(suggestedBudgetQuery).catch(ignoreError),
    ]),
  head: () => ({ meta: [{ title: "Overview · Famly" }] }),
  component: OverviewPage,
});
