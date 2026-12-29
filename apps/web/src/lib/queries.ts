import type { QueryClient } from "@tanstack/react-query";

import type { Cursor } from "#/db/pages.ts";

/**
 * Money data depends on itself in many ways, so any change refreshes all of it. Every household-data
 * query key starts with "household", so one prefix covers them all.
 */
export const refreshHouseholdData = async (queryClient: QueryClient) => {
  await queryClient.invalidateQueries({ queryKey: ["household"] });
};

/** For lists that are loaded page by page, see db/pages.ts. */
export const firstPage: Cursor | null = null;
export const nextPage = (page: { next: Cursor | null }) => page.next;
