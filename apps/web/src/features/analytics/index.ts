import { lazyRouteComponent } from "@tanstack/react-router";

/** Front door: browser-safe. */
export { analyticsQuery } from "./queries.ts";

/** Loaded on demand, so pages without charts don't download the chart library. */
export const AnalyticsPage = lazyRouteComponent(
  async () => await import("./analytics-page.tsx"),
  "AnalyticsPage"
);

/**
 * For the route's loader, which can't use AnalyticsPage itself: the router's code splitting
 * drops a route component's import from the file the loader stays in.
 */
export const preloadAnalyticsPage = async () => {
  await AnalyticsPage.preload?.();
};
