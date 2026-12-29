import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import {
  analyticsQuery,
  AnalyticsPage,
  preloadAnalyticsPage,
} from "#/features/analytics";
import { periodsQuery, suggestedPeriodQuery } from "#/features/periods";
import { ignoreError } from "#/lib/errors.ts";

export const Route = createFileRoute("/_app/analytics")({
  /** ?period=<id> shows that period. Without it, the page follows the current one. */
  validateSearch: z.object({ period: z.string().optional().catch(undefined) }),
  loaderDeps: ({ search }) => ({ period: search.period }),
  loader: async ({ context, deps }) =>
    await Promise.all([
      context.queryClient.query({
        ...analyticsQuery(deps.period),
        staleTime: "static",
      }),
      context.queryClient.query({ ...periodsQuery, staleTime: "static" }),
      context.queryClient.query(suggestedPeriodQuery).catch(ignoreError),
      preloadAnalyticsPage(),
    ]),
  head: () => ({ meta: [{ title: "Analytics · Famly" }] }),
  component: AnalyticsPage,
});
