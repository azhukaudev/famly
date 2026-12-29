import { createFileRoute } from "@tanstack/react-router";

import { membersQuery, HouseholdPage } from "#/features/household";

export const Route = createFileRoute("/_app/household")({
  loader: async ({ context }) =>
    await context.queryClient.query({ ...membersQuery, staleTime: "static" }),
  head: () => ({ meta: [{ title: "Household · Famly" }] }),
  component: HouseholdPage,
});
