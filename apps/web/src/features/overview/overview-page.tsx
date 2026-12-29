import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";

import { currentBillsQuery } from "#/features/bills";
import { NoPeriodCard } from "#/features/periods";

import { BillsCard } from "./bills-card.tsx";
import { BudgetCard } from "./budget-card.tsx";
import { HeatmapCard } from "./heatmap-card.tsx";
import { MonthSummaryCard } from "./month-summary-card.tsx";
import {
  budgetsQuery,
  monthSummaryQuery,
  spendHeatmapQuery,
} from "./queries.ts";

const routeApi = getRouteApi("/_app/");

export const OverviewPage = () => {
  const { household } = routeApi.useRouteContext();
  const { data: summary } = useSuspenseQuery(monthSummaryQuery);
  const { data: budgets } = useSuspenseQuery(budgetsQuery);
  const { data: heatmap } = useSuspenseQuery(spendHeatmapQuery);
  const { data: currentBills } = useSuspenseQuery(currentBillsQuery);
  const bills = currentBills ?? [];

  return (
    <section className="grid gap-6">
      <h1 className="text-2xl font-semibold">Overview</h1>
      {summary && budgets ? (
        <>
          <MonthSummaryCard summary={summary} currency={household.currency} />
          {bills.length > 0 && (
            <BillsCard bills={bills} currency={household.currency} />
          )}
          <BudgetCard budgets={budgets} currency={household.currency} />
        </>
      ) : (
        <NoPeriodCard />
      )}
      <HeatmapCard heatmap={heatmap} currency={household.currency} />
    </section>
  );
};
