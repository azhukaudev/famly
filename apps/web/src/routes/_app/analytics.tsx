import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { periodsQuery, suggestedPeriodQuery } from "#/features/periods";
import { analyticsQuery, AnalyticsPage, preloadAnalyticsPage } from "#/features/analytics";

export const Route = createFileRoute("/_app/analytics")({
  // ?period=<id> shows that period. Without it, the page follows the current one.
  validateSearch: z.object({ period: z.string().optional().catch(undefined) }),
  loaderDeps: ({ search }) => ({ period: search.period }),
  loader: ({ context, deps }) =>
    Promise.all([
      context.queryClient.query({ ...analyticsQuery(deps.period), staleTime: "static" }),
      context.queryClient.query({ ...periodsQuery, staleTime: "static" }),
      context.queryClient.query(suggestedPeriodQuery).catch(() => {}),
      // The page is its own download: fetch it with the data, so it never opens blank.
      preloadAnalyticsPage(),
    ]),
  head: () => ({ meta: [{ title: "Analytics · Famly" }] }),
  component: AnalyticsPage,
});
