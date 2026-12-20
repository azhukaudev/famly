import { createFileRoute } from "@tanstack/react-router";

import { categoriesQuery, CategoriesPage } from "#/features/categories";

export const Route = createFileRoute("/_app/categories")({
  head: () => ({ meta: [{ title: "Categories · Famly" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(categoriesQuery),
  component: CategoriesPage,
});
