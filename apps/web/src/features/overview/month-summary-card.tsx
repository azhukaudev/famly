import { MoneyStats, formatPeriodDates, periodDisplayName } from "#/features/periods";
import { Card, CardContent, CardHeader, CardTitle } from "#/components/ui/card.tsx";

import type { MonthSummary } from "./api.ts";

/** Earned · Spent · Left for the current period, titled with its name. */
export function MonthSummaryCard({
  summary,
  currency,
}: {
  summary: MonthSummary;
  currency: string;
}) {
  const { period } = summary;
  return (
    <Card>
      <CardHeader>
        {/* The dates go under the name when both don't fit. */}
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
          <CardTitle>{periodDisplayName(period)}</CardTitle>
          {period.name?.trim() && (
            <p className="text-sm text-muted-foreground">
              {formatPeriodDates(period.startDate, period.endDate)}
            </p>
          )}
        </div>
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
}
