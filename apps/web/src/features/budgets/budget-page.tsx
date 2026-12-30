import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi, Link, useRouter } from "@tanstack/react-router";
import { Pencil } from "lucide-react";

import { DeleteButton } from "#/components/delete-button.tsx";
import { Button } from "#/components/ui/button.tsx";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "#/components/ui/card.tsx";
import {
  BudgetBillsCard,
  budgetBillsQuery,
  toPayTotal,
} from "#/features/bills";
import { refreshHouseholdData } from "#/lib/queries.ts";

import { deleteBudget, saveBudgetLimits } from "./api.ts";
import { BudgetDialog } from "./budget-dialog.tsx";
import { BudgetLimitsCard } from "./budget-limits-card.tsx";
import { formatBudgetDates, budgetDisplayName } from "./dates.ts";
import { MoneyStats } from "./money-stats.tsx";
import { budgetQuery } from "./queries.ts";

const routeApi = getRouteApi("/_app/budgets/$budgetId");

export const BudgetPage = () => {
  const { household } = routeApi.useRouteContext();
  const { budgetId } = routeApi.useParams();
  const { data, dataUpdatedAt } = useSuspenseQuery(budgetQuery(budgetId));

  const { data: bills, dataUpdatedAt: billsUpdatedAt } = useSuspenseQuery(
    budgetBillsQuery(budgetId)
  );

  const queryClient = useQueryClient();
  const router = useRouter();

  if (!data) {
    return (
      <section className="text-muted-foreground flex flex-col items-center gap-4 rounded-lg border border-dashed p-10 text-center">
        Budget not found
        <Button variant="outline" size="sm" asChild>
          <Link to="/budgets">Go to Budgets</Link>
        </Button>
      </section>
    );
  }

  const { budget, categories } = data;
  const dates = formatBudgetDates(budget.startDate, budget.endDate);

  return (
    <section className="grid gap-6">
      <div className="flex items-center justify-between gap-4">
        <div className="grid gap-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold">
            {budgetDisplayName(budget)}
            {budget.isCurrent && (
              <span className="bg-primary text-primary-foreground rounded-full px-2 py-0.5 text-xs font-medium">
                Current
              </span>
            )}
          </h1>
          {budget.name !== null && (
            <p className="text-muted-foreground text-sm">{dates}</p>
          )}
        </div>
        <div className="flex gap-1">
          <BudgetDialog
            budget={budget}
            trigger={
              <Button variant="ghost" size="icon-sm" aria-label="Edit budget">
                <Pencil />
              </Button>
            }
          />
          <DeleteButton
            label="Delete budget"
            title="Delete this budget?"
            description="Spends and incomes stay."
            onDelete={async () => {
              await deleteBudget({ data: { id: budget.id } });

              if (
                router.matchRoute({
                  to: "/budgets/$budgetId",
                  params: { budgetId: budget.id },
                })
              ) {
                await router.navigate({ to: "/budgets" });
              }

              await refreshHouseholdData(queryClient);
            }}
          />
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Summary</CardTitle>
        </CardHeader>
        <CardContent>
          <MoneyStats
            earned={budget.earned}
            spent={budget.spent}
            toPay={bills && bills.length > 0 ? toPayTotal(bills) : null}
            currency={household.currency}
          />
        </CardContent>
      </Card>
      <BudgetLimitsCard
        key={budget.id}
        categories={categories}
        fetchedAt={dataUpdatedAt}
        currency={household.currency}
        onSave={async (limits) => {
          await saveBudgetLimits({ data: { budgetId: budget.id, limits } });
        }}
      />
      {bills && bills.length > 0 && (
        <BudgetBillsCard
          key={budget.id}
          budgetId={budget.id}
          bills={bills}
          fetchedAt={billsUpdatedAt}
          currency={household.currency}
        />
      )}
    </section>
  );
};
