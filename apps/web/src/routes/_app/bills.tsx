import { createFileRoute } from "@tanstack/react-router";

import { billsQuery, BillsPage } from "#/features/bills";
import { categoriesQuery } from "#/features/categories";

export const Route = createFileRoute("/_app/bills")({
  loader: async ({ context }) =>
    await Promise.all([
      context.queryClient.query({ ...billsQuery, staleTime: "static" }),
      context.queryClient.query({ ...categoriesQuery, staleTime: "static" }),
    ]),
  head: () => ({ meta: [{ title: "Bills · Famly" }] }),
  component: BillsPage,
});
