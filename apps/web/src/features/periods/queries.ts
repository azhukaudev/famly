import { queryOptions } from "@tanstack/react-query";

import { getCurrentPeriod, getPeriod, listPeriods, suggestPeriodDates } from "./api.ts";

export const periodsQuery = queryOptions({
  queryKey: ["family", "periods", "list"],
  queryFn: () => listPeriods(),
});

export const periodQuery = (id: string) =>
  queryOptions({
    queryKey: ["family", "periods", "detail", id],
    queryFn: () => getPeriod({ data: { id } }),
  });

export const currentPeriodQuery = queryOptions({
  queryKey: ["family", "periods", "current"],
  queryFn: () => getCurrentPeriod(),
});

export const suggestedPeriodQuery = queryOptions({
  queryKey: ["family", "periods", "suggested"],
  queryFn: () => suggestPeriodDates(),
});
