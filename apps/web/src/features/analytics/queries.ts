import { queryOptions } from "@tanstack/react-query";

import { getAnalytics } from "./api.ts";

export const analyticsQuery = queryOptions({
  queryKey: ["family", "analytics"],
  queryFn: () => getAnalytics(),
});
