import { Link } from "@tanstack/react-router";

import { BudgetBar, SpentOfLimit } from "#/features/periods";
import { CategoryLabel } from "#/components/category-label.tsx";
import { Button } from "#/components/ui/button.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "#/components/ui/card.tsx";

import type { Budgets } from "./api.ts";

export function BudgetCard({ budgets, currency }: { budgets: Budgets; currency: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Budgets</CardTitle>
      </CardHeader>
      <CardContent>
        {budgets.items.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-6 text-center text-muted-foreground">
            No limits yet.
            <Button variant="outline" size="sm" asChild>
              <Link to="/periods/$periodId" params={{ periodId: budgets.period.id }}>
                Set limits
              </Link>
            </Button>
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-x-10 gap-y-5 md:grid-cols-2">
            {budgets.items.map((item) => (
              <BudgetRow key={item.id} item={item} currency={currency} />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function BudgetRow({ item, currency }: { item: Budgets["items"][number]; currency: string }) {
  return (
    <li className="grid grid-cols-1 gap-2">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 wrap-anywhere">
        <CategoryLabel name={item.name} icon={item.icon} color={item.color} />
        <SpentOfLimit spent={item.spent} limit={item.limit} currency={currency} />
      </div>
      <BudgetBar label={item.name} spent={item.spent} limit={item.limit} currency={currency} />
    </li>
  );
}
