import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "#/components/ui/card.tsx";
import {
  MoneyStats,
  formatPeriodDates,
  periodDisplayName,
} from "#/features/periods";

import type { MonthSummary } from "./api.ts";

/** Earned · Spent · Left for the current period, titled with its name. */
export const MonthSummaryCard = ({
  summary,
  currency,
}: {
  summary: MonthSummary;
  currency: string;
}) => {
  const { period } = summary;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{periodDisplayName(period)}</CardTitle>
        {(period.name?.trim() ?? "") !== "" && (
          <CardAction>
            <p className="text-muted-foreground text-sm">
              {formatPeriodDates(period.startDate, period.endDate)}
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
