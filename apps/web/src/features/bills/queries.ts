import { queryOptions } from "@tanstack/react-query";

import { getCurrentBills, getBudgetBills, listBills } from "./api.ts";

export const billsQuery = queryOptions({
  queryKey: ["household", "bills"],
  queryFn: async () => await listBills(),
});

export const budgetBillsQuery = (budgetId: string) =>
  queryOptions({
    queryKey: ["household", "budget-bills", budgetId],
    queryFn: async () => await getBudgetBills({ data: { id: budgetId } }),
  });

export const currentBillsQuery = queryOptions({
  queryKey: ["household", "current-bills"],
  queryFn: async () => await getCurrentBills(),
});
