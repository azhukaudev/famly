import type { QueryClient } from "@tanstack/react-query";

/**
 * Money data depends on itself in many ways, so any change refreshes all of it. Every family-data
 * query key starts with "family", so one prefix covers them all.
 */
export function refreshFamilyData(queryClient: QueryClient) {
  return queryClient.invalidateQueries({ queryKey: ["family"] });
}
