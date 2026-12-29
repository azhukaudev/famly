import { infiniteQueryOptions } from "@tanstack/react-query";

import { firstPage, nextPage } from "#/lib/queries.ts";

import { listSpends } from "./api.ts";

/** The household's spends, or one day's. */
export const spendsQuery = (date?: string) =>
  infiniteQueryOptions({
    queryKey: ["household", "spends", { date }],
    queryFn: async ({ pageParam }) =>
      await listSpends({ data: { date, after: pageParam } }),
    initialPageParam: firstPage,
    getNextPageParam: nextPage,
  });
