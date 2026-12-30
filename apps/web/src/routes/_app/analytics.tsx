import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import {
  analyticsQuery,
  AnalyticsPage,
  preloadAnalyticsPage,
} from "#/features/analytics";
import { budgetsQuery, suggestedBudgetQuery } from "#/features/budgets";
import { ignoreError } from "#/lib/errors.ts";

export const Route = createFileRoute("/_app/analytics")({
  /** ?budget=<id> shows that budget. Without it, the page follows the current one. */
  validateSearch: z.object({ budget: z.string().optional().catch(undefined) }),
  loaderDeps: ({ search }) => ({ budget: search.budget }),
  loader: async ({ context, deps }) =>
    await Promise.all([
      context.queryClient.query({
        ...analyticsQuery(deps.budget),
        staleTime: "static",
      }),
      context.queryClient.query({ ...budgetsQuery, staleTime: "static" }),
      context.queryClient.query(suggestedBudgetQuery).catch(ignoreError),
      preloadAnalyticsPage(),
    ]),
  head: () => ({ meta: [{ title: "Analytics · Famly" }] }),
  component: AnalyticsPage,
});
