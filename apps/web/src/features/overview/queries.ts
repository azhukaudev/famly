import { queryOptions } from "@tanstack/react-query";

import { getBudgets, getMonthSummary } from "./api.ts";

export const budgetsQuery = queryOptions({
  queryKey: ["family", "budgets"],
  queryFn: () => getBudgets(),
});

export const monthSummaryQuery = queryOptions({
  queryKey: ["family", "month-summary"],
  queryFn: () => getMonthSummary(),
});
