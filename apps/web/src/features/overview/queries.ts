import { queryOptions } from "@tanstack/react-query";

import { getBudgets, getMonthSummary, getSpendHeatmap } from "./api.ts";

export const budgetsQuery = queryOptions({
  queryKey: ["family", "budgets"],
  queryFn: async () => await getBudgets(),
});

export const monthSummaryQuery = queryOptions({
  queryKey: ["family", "month-summary"],
  queryFn: async () => await getMonthSummary(),
});

export const spendHeatmapQuery = queryOptions({
  queryKey: ["family", "spend-heatmap"],
  queryFn: async () => await getSpendHeatmap(),
});
