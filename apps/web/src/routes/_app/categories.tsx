import { createFileRoute } from "@tanstack/react-router";

import { categoriesQuery, CategoriesPage } from "#/features/categories";

export const Route = createFileRoute("/_app/categories")({
  loader: async ({ context }) =>
    await context.queryClient.query({
      ...categoriesQuery,
      staleTime: "static",
    }),
  head: () => ({ meta: [{ title: "Categories · Famly" }] }),
  component: CategoriesPage,
});
