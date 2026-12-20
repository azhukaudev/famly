import { createFileRoute } from "@tanstack/react-router";

import { membersQuery, FamilyPage } from "#/features/family";

export const Route = createFileRoute("/_app/family")({
  head: () => ({ meta: [{ title: "Family · Famly" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(membersQuery),
  component: FamilyPage,
});
