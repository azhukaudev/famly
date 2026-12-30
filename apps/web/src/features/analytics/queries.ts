import { queryOptions } from "@tanstack/react-query";

import { getAnalytics } from "./api.ts";

/** Without a budget id, it's about the current budget. */
export const analyticsQuery = (budgetId?: string) =>
  queryOptions({
    queryKey: ["household", "analytics", budgetId ?? "current"],
    queryFn: async () =>
      await getAnalytics({
        data: budgetId === undefined ? undefined : { id: budgetId },
      }),
  });
