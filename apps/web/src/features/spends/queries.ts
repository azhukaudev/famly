import { queryOptions } from "@tanstack/react-query";

import { listSpends } from "./api.ts";

export const spendsQuery = queryOptions({
  queryKey: ["family", "spends"],
  queryFn: () => listSpends(),
});
