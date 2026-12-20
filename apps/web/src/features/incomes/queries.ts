import { queryOptions } from "@tanstack/react-query";

import { listIncomes } from "./api.ts";

export const incomesQuery = queryOptions({
  queryKey: ["family", "incomes"],
  queryFn: () => listIncomes(),
});
