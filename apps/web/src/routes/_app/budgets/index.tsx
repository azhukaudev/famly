import { createFileRoute } from "@tanstack/react-router";

import {
  budgetsQuery,
  suggestedBudgetQuery,
  BudgetsPage,
} from "#/features/budgets";
import { ignoreError } from "#/lib/errors.ts";

export const Route = createFileRoute("/_app/budgets/")({
  loader: async ({ context }) =>
    await Promise.all([
      context.queryClient.query({ ...budgetsQuery, staleTime: "static" }),
      context.queryClient.query(suggestedBudgetQuery).catch(ignoreError),
    ]),
  head: () => ({ meta: [{ title: "Budgets · Famly" }] }),
  component: BudgetsPage,
});
