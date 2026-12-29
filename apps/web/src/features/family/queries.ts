import { queryOptions } from "@tanstack/react-query";

import { listMembers } from "./api.ts";

export const membersQuery = queryOptions({
  queryKey: ["family", "members"],
  queryFn: async () => await listMembers(),
});
