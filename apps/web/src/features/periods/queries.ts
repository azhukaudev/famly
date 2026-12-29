import { queryOptions } from "@tanstack/react-query";

import { getPeriod, listPeriods, suggestPeriodDates } from "./api.ts";

export const periodsQuery = queryOptions({
  queryKey: ["family", "periods", "list"],
  queryFn: async () => await listPeriods(),
});

export const periodQuery = (id: string) =>
  queryOptions({
    queryKey: ["family", "periods", "detail", id],
    queryFn: async () => await getPeriod({ data: { id } }),
  });

export const suggestedPeriodQuery = queryOptions({
  queryKey: ["family", "periods", "suggested"],
  queryFn: async () => await suggestPeriodDates(),
});
