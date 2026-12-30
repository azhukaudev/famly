import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";

import { currentBillsQuery } from "#/features/bills";
import { NoBudgetCard } from "#/features/budgets";

import { BillsCard } from "./bills-card.tsx";
import { HeatmapCard } from "./heatmap-card.tsx";
import { LimitsCard } from "./limits-card.tsx";
import { MonthSummaryCard } from "./month-summary-card.tsx";
import {
  limitsQuery,
  monthSummaryQuery,
  spendHeatmapQuery,
} from "./queries.ts";

const routeApi = getRouteApi("/_app/");

export const OverviewPage = () => {
  const { household } = routeApi.useRouteContext();
  const { data: summary } = useSuspenseQuery(monthSummaryQuery);
  const { data: limits } = useSuspenseQuery(limitsQuery);
  const { data: heatmap } = useSuspenseQuery(spendHeatmapQuery);
  const { data: currentBills } = useSuspenseQuery(currentBillsQuery);
  const bills = currentBills ?? [];

  return (
    <section className="grid gap-6">
      <h1 className="text-2xl font-semibold">Overview</h1>
      {summary && limits ? (
        <>
          <MonthSummaryCard summary={summary} currency={household.currency} />
          {bills.length > 0 && (
            <BillsCard bills={bills} currency={household.currency} />
          )}
          <LimitsCard limits={limits} currency={household.currency} />
        </>
      ) : (
        <NoBudgetCard />
      )}
      <HeatmapCard heatmap={heatmap} currency={household.currency} />
    </section>
  );
};
