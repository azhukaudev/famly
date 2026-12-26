import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "#/components/ui/select.tsx";
import { NoPeriodCard, periodDisplayName, periodsQuery } from "#/features/periods";

import { CategoryCard } from "./category-card.tsx";
import { PaceCard } from "./pace-card.tsx";
import { analyticsQuery } from "./queries.ts";

const routeApi = getRouteApi("/_app/analytics");

export function AnalyticsPage() {
  const { family } = routeApi.useRouteContext();
  const search = routeApi.useSearch();
  const { data } = useSuspenseQuery(analyticsQuery(search.period));

  return (
    <section className="grid grid-cols-1 gap-6">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h1 className="text-2xl font-semibold">Analytics</h1>
        <PeriodPicker shown={data?.period.id} />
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

/** Picks the period the charts are about. `shown` is missing when no period covers today. */
function PeriodPicker({ shown }: { shown: string | undefined }) {
  const { data: periods } = useSuspenseQuery(periodsQuery);
  const navigate = routeApi.useNavigate();

  if (periods.length === 0) {
    return null;
  }
  return (
    <Select
      value={shown ?? ""}
      onValueChange={(id) => {
        const isCurrent = periods.some((period) => period.id === id && period.isCurrent);
        void navigate({ search: { period: isCurrent ? undefined : id } });
      }}
    >
      <SelectTrigger aria-label="Period" className="max-w-full">
        <SelectValue placeholder="Pick a period" />
      </SelectTrigger>
      <SelectContent>
        {periods.map((period) => (
          <SelectItem key={period.id} value={period.id}>
            {periodDisplayName(period)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
