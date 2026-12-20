import { createFileRoute } from "@tanstack/react-router";

import { spendsQuery, SpendsPage } from "#/features/spends";
import { categoriesQuery } from "#/features/categories";

export const Route = createFileRoute("/_app/spends")({
  head: () => ({ meta: [{ title: "Spends · Famly" }] }),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(spendsQuery),
      context.queryClient.ensureQueryData(categoriesQuery),
    ]),
  component: SpendsPage,
});
