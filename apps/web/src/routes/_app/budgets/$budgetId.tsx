import { createFileRoute } from "@tanstack/react-router";

import { budgetBillsQuery } from "#/features/bills";
import { budgetDisplayName, budgetQuery, BudgetPage } from "#/features/budgets";

export const Route = createFileRoute("/_app/budgets/$budgetId")({
  loader: async ({ context, params }) => {
    const [budget] = await Promise.all([
      context.queryClient.query({
        ...budgetQuery(params.budgetId),
        staleTime: "static",
      }),
      context.queryClient.query({
        ...budgetBillsQuery(params.budgetId),
        staleTime: "static",
      }),
    ]);

    return budget;
  },
  head: ({ loaderData }) => ({
    meta: [
      {
        title: `${loaderData ? budgetDisplayName(loaderData.budget) : "Budget not found"} · Famly`,
      },
    ],
  }),
  component: BudgetPage,
});
