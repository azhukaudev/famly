import { getRouteApi } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";

import { PeriodDialog } from "#/features/periods";
import { Button } from "#/components/ui/button.tsx";
import { Card, CardContent } from "#/components/ui/card.tsx";

import { BudgetCard } from "./budget-card.tsx";
import { HeatmapCard } from "./heatmap-card.tsx";
import { MonthSummaryCard } from "./month-summary-card.tsx";
import { budgetsQuery, monthSummaryQuery, spendHeatmapQuery } from "./queries.ts";

const routeApi = getRouteApi("/_app/");

export function OverviewPage() {
  const { family } = routeApi.useRouteContext();
  const { data: summary } = useSuspenseQuery(monthSummaryQuery);
  const { data: budgets } = useSuspenseQuery(budgetsQuery);
  const { data: heatmap } = useSuspenseQuery(spendHeatmapQuery);

  return (
    <section className="grid gap-6">
      <h1 className="text-2xl font-semibold">Overview</h1>
      {summary && budgets ? (
        <>
          <MonthSummaryCard summary={summary} currency={family.currency} />
          <BudgetCard budgets={budgets} currency={family.currency} />
        </>
      ) : (
        <Card>
          <CardContent>
            <div className="flex flex-col items-center gap-4 py-6 text-center text-muted-foreground">
              No period for today
              <PeriodDialog
                trigger={
                  <Button>
                    <Plus />
                    Create period
                  </Button>
                }
              />
            </div>
          </CardContent>
        </Card>
      )}
      <HeatmapCard heatmap={heatmap} currency={family.currency} />
    </section>
  );
}
