import { queryOptions } from "@tanstack/react-query";

import { getCurrentBills, getPeriodBills, listBills } from "./api.ts";

export const billsQuery = queryOptions({
  queryKey: ["family", "bills"],
  queryFn: () => listBills(),
});

export const periodBillsQuery = (periodId: string) =>
  queryOptions({
    queryKey: ["family", "period-bills", periodId],
    queryFn: () => getPeriodBills({ data: { id: periodId } }),
  });

export const currentBillsQuery = queryOptions({
  queryKey: ["family", "current-bills"],
  queryFn: () => getCurrentBills(),
});
