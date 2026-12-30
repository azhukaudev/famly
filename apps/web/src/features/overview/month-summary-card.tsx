import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "#/components/ui/card.tsx";
import {
  MoneyStats,
  formatBudgetDates,
  budgetDisplayName,
} from "#/features/budgets";

import type { MonthSummary } from "./api.ts";

/** Earned · Spent · Left for the current budget, titled with its name. */
export const MonthSummaryCard = ({
  summary,
  currency,
}: {
  summary: MonthSummary;
  currency: string;
}) => {
  const { budget } = summary;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{budgetDisplayName(budget)}</CardTitle>
        {(budget.name?.trim() ?? "") !== "" && (
          <CardAction>
            <p className="text-muted-foreground text-sm">
              {formatBudgetDates(budget.startDate, budget.endDate)}
            </p>
          </CardAction>
        )}
      </CardHeader>
      <CardContent>
        <MoneyStats
          earned={summary.earned}
          spent={summary.spent}
          toPay={summary.toPay}
          currency={currency}
        />
      </CardContent>
    </Card>
  );
};
