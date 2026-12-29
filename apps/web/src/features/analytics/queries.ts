import { queryOptions } from "@tanstack/react-query";

import { getAnalytics } from "./api.ts";

/** Without a period id, it's about the current period. */
export const analyticsQuery = (periodId?: string) =>
  queryOptions({
    queryKey: ["household", "analytics", periodId ?? "current"],
    queryFn: async () =>
      await getAnalytics({
        data: periodId === undefined ? undefined : { id: periodId },
      }),
  });
