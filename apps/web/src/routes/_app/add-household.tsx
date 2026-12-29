import { createFileRoute } from "@tanstack/react-router";

import { AddHouseholdPage } from "#/features/household";

export const Route = createFileRoute("/_app/add-household")({
  head: () => ({ meta: [{ title: "Add household · Famly" }] }),
  component: AddHouseholdPage,
});
