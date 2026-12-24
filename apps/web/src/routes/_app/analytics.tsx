import { createFileRoute } from "@tanstack/react-router";

import { suggestedPeriodQuery } from "#/features/periods";
import { analyticsQuery, AnalyticsPage, preloadAnalyticsPage } from "#/features/analytics";

export const Route = createFileRoute("/_app/analytics")({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.query({ ...analyticsQuery, staleTime: "static" }),
      context.queryClient.query(suggestedPeriodQuery).catch(() => {}),
      // The page is its own download: fetch it with the data, so it never opens blank.
      preloadAnalyticsPage(),
    ]),
  head: () => ({ meta: [{ title: "Analytics · Famly" }] }),
  component: AnalyticsPage,
});
