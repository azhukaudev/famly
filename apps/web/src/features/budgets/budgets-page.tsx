import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import { cn } from "cn";
import { Plus } from "lucide-react";

import { TableCard } from "#/components/table-card.tsx";
import { Button } from "#/components/ui/button.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "#/components/ui/table.tsx";
import { formatMoney } from "#/lib/money.ts";

import { BudgetDialog } from "./budget-dialog.tsx";
import { formatBudgetDates, budgetDisplayName } from "./dates.ts";
import { budgetsQuery } from "./queries.ts";

const routeApi = getRouteApi("/_app/budgets/");

export const BudgetsPage = () => {
  const { household } = routeApi.useRouteContext();
  const { data: budgets } = useSuspenseQuery(budgetsQuery);
  const navigate = useNavigate();
  const hasBills = budgets.some((budget) => budget.toPay !== null);

  return (
    <section className="grid gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Budgets</h1>
        <BudgetDialog
          trigger={
            <Button>
              <Plus />
              New budget
            </Button>
          }
        />
      </div>

      {budgets.length === 0 ? (
        <p className="text-muted-foreground rounded-lg border border-dashed p-10 text-center">
          No budgets yet.
        </p>
      ) : (
        <TableCard>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Dates</TableHead>
                <TableHead className="text-right">Earned</TableHead>
                <TableHead className="text-right">Spent</TableHead>
                {hasBills && (
                  <TableHead className="text-right">To pay</TableHead>
                )}
                <TableHead className="text-right">Left</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {budgets.map((budget) => {
                const toPay = budget.toPay ?? 0;
                const left = budget.earned - budget.spent - toPay;

                return (
                  <TableRow
                    key={budget.id}
                    className="cursor-pointer"
                    onClick={() => {
                      void navigate({
                        to: "/budgets/$budgetId",
                        params: { budgetId: budget.id },
                      });
                    }}
                  >
                    <TableCell>
                      <span className="inline-flex items-center gap-2 font-medium">
                        <Link
                          to="/budgets/$budgetId"
                          params={{ budgetId: budget.id }}
                          className="hover:underline"
                          onClick={(event) => {
                            event.stopPropagation();
                          }}
                        >
                          {budgetDisplayName(budget)}
                        </Link>
                        {budget.isCurrent && (
                          <span className="bg-primary text-primary-foreground rounded-full px-2 py-0.5 text-xs font-medium">
                            Current
                          </span>
                        )}
                      </span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <span className="text-muted-foreground">
                        {formatBudgetDates(budget.startDate, budget.endDate)}
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      <span className="tabular-nums">
                        {formatMoney(budget.earned, household.currency)}
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      <span className="tabular-nums">
                        {formatMoney(budget.spent, household.currency)}
                      </span>
                    </TableCell>
                    {hasBills && (
                      <TableCell className="text-right">
                        <span className="tabular-nums">
                          {formatMoney(toPay, household.currency)}
                        </span>
                      </TableCell>
                    )}
                    <TableCell className="text-right">
                      <span
                        className={cn(
                          "font-medium tabular-nums",
                          left < 0 && "text-destructive"
                        )}
                      >
                        {formatMoney(left, household.currency)}
                      </span>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableCard>
      )}
    </section>
  );
};
