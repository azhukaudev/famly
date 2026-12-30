import { queryOptions } from "@tanstack/react-query";

import { getBudget, listBudgets, suggestBudgetDates } from "./api.ts";

export const budgetsQuery = queryOptions({
  queryKey: ["household", "budgets", "list"],
  queryFn: async () => await listBudgets(),
});

export const budgetQuery = (id: string) =>
  queryOptions({
    queryKey: ["household", "budgets", "detail", id],
    queryFn: async () => await getBudget({ data: { id } }),
  });

export const suggestedBudgetQuery = queryOptions({
  queryKey: ["household", "budgets", "suggested"],
  queryFn: async () => await suggestBudgetDates(),
});
