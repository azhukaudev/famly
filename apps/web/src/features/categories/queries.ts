import { queryOptions } from "@tanstack/react-query";

import { listCategories } from "./api.ts";

export const categoriesQuery = queryOptions({
  queryKey: ["family", "categories"],
  queryFn: () => listCategories(),
});
