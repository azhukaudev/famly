import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "#/components/ui/select.tsx";
import {
  NoBudgetCard,
  budgetDisplayName,
  budgetsQuery,
} from "#/features/budgets";

import { CategoryCard } from "./category-card.tsx";
import { PaceCard } from "./pace-card.tsx";
import { analyticsQuery } from "./queries.ts";

const routeApi = getRouteApi("/_app/analytics");

export const AnalyticsPage = () => {
  const { household } = routeApi.useRouteContext();
  const search = routeApi.useSearch();
  const { data } = useSuspenseQuery(analyticsQuery(search.budget));

  return (
    <section className="grid gap-6">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h1 className="text-2xl font-semibold">Analytics</h1>
        <BudgetPicker shown={data?.budget.id} />
      </div>
      {data ? (
        <>
          <PaceCard analytics={data} currency={household.currency} />
          <CategoryCard
            categories={data.categories}
            currency={household.currency}
          />
        </>
      ) : (
        <NoBudgetCard />
      )}
    </section>
  );
};

const BudgetPicker = ({ shown }: { shown: string | undefined }) => {
  const { data: budgets } = useSuspenseQuery(budgetsQuery);
  const navigate = routeApi.useNavigate();

  if (budgets.length === 0) {
    return null;
  }

  return (
    <Select
      value={shown ?? ""}
      onValueChange={(id) => {
        const isCurrent = budgets.some(
          (budget) => budget.id === id && budget.isCurrent
        );

        void navigate({ search: { budget: isCurrent ? undefined : id } });
      }}
    >
      <SelectTrigger aria-label="Budget" className="max-w-full">
        <SelectValue placeholder="Pick a budget" />
      </SelectTrigger>
      <SelectContent>
        {budgets.map((budget) => (
          <SelectItem key={budget.id} value={budget.id}>
            {budgetDisplayName(budget)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
};
