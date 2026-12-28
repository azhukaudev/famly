import { infiniteQueryOptions } from "@tanstack/react-query";

import { firstPage, nextPage } from "#/lib/queries.ts";

import { listIncomes } from "./api.ts";

export const incomesQuery = infiniteQueryOptions({
  queryKey: ["family", "incomes"],
  queryFn: ({ pageParam }) => listIncomes({ data: { after: pageParam } }),
  initialPageParam: firstPage,
  getNextPageParam: nextPage,
});
