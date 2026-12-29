import { createFileRoute } from "@tanstack/react-router";

import { membersQuery, FamilyPage } from "#/features/family";

export const Route = createFileRoute("/_app/family")({
  loader: async ({ context }) =>
    await context.queryClient.query({ ...membersQuery, staleTime: "static" }),
  head: () => ({ meta: [{ title: "Family · Famly" }] }),
  component: FamilyPage,
});
