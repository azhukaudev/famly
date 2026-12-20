import { queryOptions } from "@tanstack/react-query";

import { getBudgets, getMonthSummary, getSpendHeatmap } from "./api.ts";

export const budgetsQuery = queryOptions({
  queryKey: ["family", "budgets"],
  queryFn: () => getBudgets(),
});

export const monthSummaryQuery = queryOptions({
  queryKey: ["family", "month-summary"],
  queryFn: () => getMonthSummary(),
});

export const spendHeatmapQuery = queryOptions({
  queryKey: ["family", "spend-heatmap"],
  queryFn: () => getSpendHeatmap(),
});
