import { queryOptions } from "@tanstack/react-query";

import { getLimits, getMonthSummary, getSpendHeatmap } from "./api.ts";

export const limitsQuery = queryOptions({
  queryKey: ["household", "limits"],
  queryFn: async () => await getLimits(),
});

export const monthSummaryQuery = queryOptions({
  queryKey: ["household", "month-summary"],
  queryFn: async () => await getMonthSummary(),
});

export const spendHeatmapQuery = queryOptions({
  queryKey: ["household", "spend-heatmap"],
  queryFn: async () => await getSpendHeatmap(),
});
