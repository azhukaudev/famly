import { createFileRoute } from "@tanstack/react-router";

import { spendsQuery, SpendsPage } from "#/features/spends";
import { categoriesQuery } from "#/features/categories";

export const Route = createFileRoute("/_app/spends")({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.query({ ...spendsQuery, staleTime: "static" }),
      context.queryClient.query({ ...categoriesQuery, staleTime: "static" }),
    ]),
  head: () => ({ meta: [{ title: "Spends · Famly" }] }),
  component: SpendsPage,
});
