import { queryOptions } from "@tanstack/react-query";

import { getBudgets, getMonthSummary, getSpendHeatmap } from "./api.ts";

export const budgetsQuery = queryOptions({
  queryKey: ["household", "budgets"],
  queryFn: async () => await getBudgets(),
});

export const monthSummaryQuery = queryOptions({
  queryKey: ["household", "month-summary"],
  queryFn: async () => await getMonthSummary(),
});

export const spendHeatmapQuery = queryOptions({
  queryKey: ["household", "spend-heatmap"],
  queryFn: async () => await getSpendHeatmap(),
});
