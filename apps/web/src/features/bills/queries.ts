import { queryOptions } from "@tanstack/react-query";

import { getCurrentBills, getPeriodBills, listBills } from "./api.ts";

export const billsQuery = queryOptions({
  queryKey: ["household", "bills"],
  queryFn: async () => await listBills(),
});

export const periodBillsQuery = (periodId: string) =>
  queryOptions({
    queryKey: ["household", "period-bills", periodId],
    queryFn: async () => await getPeriodBills({ data: { id: periodId } }),
  });

export const currentBillsQuery = queryOptions({
  queryKey: ["household", "current-bills"],
  queryFn: async () => await getCurrentBills(),
});
