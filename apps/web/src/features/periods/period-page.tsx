import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Pencil } from "lucide-react";

import { DeleteButton } from "#/components/delete-button.tsx";
import { Button } from "#/components/ui/button.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "#/components/ui/card.tsx";
import { refreshFamilyData } from "#/lib/queries.ts";
import { PeriodBillsCard, periodBillsQuery, toPayTotal } from "#/features/bills";

import { MoneyStats } from "./money-stats.tsx";
import { PeriodDialog } from "./period-dialog.tsx";
import { PeriodLimitsCard } from "./period-limits-card.tsx";
import { formatPeriodDates, periodDisplayName } from "./dates.ts";
import { deletePeriod } from "./api.ts";
import { periodQuery } from "./queries.ts";

const routeApi = getRouteApi("/_app/periods/$periodId");

export function PeriodPage() {
  const { family } = routeApi.useRouteContext();
  const { periodId } = routeApi.useParams();
  const { data, dataUpdatedAt } = useSuspenseQuery(periodQuery(periodId));
  const { data: bills, dataUpdatedAt: billsUpdatedAt } = useSuspenseQuery(
    periodBillsQuery(periodId),
  );
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  if (!data) {
    return (
      <section className="flex flex-col items-center gap-4 rounded-lg border border-dashed p-10 text-center text-muted-foreground">
        Period not found
        <Button variant="outline" size="sm" asChild>
          <Link to="/periods">Go to Periods</Link>
        </Button>
      </section>
    );
  }

  const { period, categories } = data;
  const dates = formatPeriodDates(period.startDate, period.endDate);

  return (
    <section className="grid gap-6">
      <div className="flex items-center justify-between gap-4">
        <div className="grid gap-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold">
            {periodDisplayName(period)}
            {period.isCurrent && (
              <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground">
                Current
              </span>
            )}
          </h1>
          {period.name && <p className="text-sm text-muted-foreground">{dates}</p>}
        </div>
        <div className="flex gap-1">
          <PeriodDialog
            period={period}
            trigger={
              <Button variant="ghost" size="icon-sm" aria-label="Edit period">
                <Pencil />
              </Button>
            }
          />
          <DeleteButton
            label="Delete period"
            title="Delete this period?"
            description="Spends and incomes stay."
            onDelete={async () => {
              await deletePeriod({ data: { id: period.id } });
              // Leave first, so this page doesn't flash "Period not found".
              await navigate({ to: "/periods" });
              await refreshFamilyData(queryClient);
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
            earned={period.earned}
            spent={period.spent}
            toPay={bills && bills.length > 0 ? toPayTotal(bills) : null}
            currency={family.currency}
          />
        </CardContent>
      </Card>
      <PeriodLimitsCard
        key={period.id}
        periodId={period.id}
        categories={categories}
        fetchedAt={dataUpdatedAt}
        currency={family.currency}
      />
      {bills && bills.length > 0 && (
        <PeriodBillsCard
          key={period.id}
          periodId={period.id}
          bills={bills}
          fetchedAt={billsUpdatedAt}
          currency={family.currency}
        />
      )}
    </section>
  );
}
