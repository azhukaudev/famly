import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";

import { NoPeriodCard, periodDisplayName } from "#/features/periods";

import { CategoryCard } from "./category-card.tsx";
import { PaceCard } from "./pace-card.tsx";
import { analyticsQuery } from "./queries.ts";

const routeApi = getRouteApi("/_app/analytics");

export function AnalyticsPage() {
  const { family } = routeApi.useRouteContext();
  const { data } = useSuspenseQuery(analyticsQuery);

  return (
    <section className="grid gap-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h1 className="text-2xl font-semibold">Analytics</h1>
        {data && <p className="text-sm text-muted-foreground">{periodDisplayName(data.period)}</p>}
      </div>
      {data ? (
        <>
          <PaceCard analytics={data} currency={family.currency} />
          <CategoryCard categories={data.categories} currency={family.currency} />
        </>
      ) : (
        <NoPeriodCard />
      )}
    </section>
  );
}
