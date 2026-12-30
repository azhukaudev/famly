import { Link } from "@tanstack/react-router";

import { CategoryLabel } from "#/components/category-label.tsx";
import { Button } from "#/components/ui/button.tsx";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "#/components/ui/card.tsx";
import { LimitBar, SpentOfLimit } from "#/features/budgets";

import type { Limits } from "./api.ts";

export const LimitsCard = ({
  limits,
  currency,
}: {
  limits: Limits;
  currency: string;
}) => (
  <Card>
    <CardHeader>
      <CardTitle>Limits</CardTitle>
    </CardHeader>
    <CardContent>
      {limits.items.length === 0 ? (
        <div className="text-muted-foreground flex flex-col items-center gap-3 py-6 text-center">
          No limits yet.
          <Button variant="outline" size="sm" asChild>
            <Link
              to="/budgets/$budgetId"
              params={{ budgetId: limits.budget.id }}
            >
              Set limits
            </Link>
          </Button>
        </div>
      ) : (
        <ul className="grid gap-x-10 gap-y-5 md:grid-cols-2">
          {limits.items.map((item) => (
            <LimitRow key={item.id} item={item} currency={currency} />
          ))}
        </ul>
      )}
    </CardContent>
  </Card>
);

const LimitRow = ({
  item,
  currency,
}: {
  item: Limits["items"][number];
  currency: string;
}) => (
  <li className="grid gap-2">
    <div className="flex items-center justify-between gap-4">
      <CategoryLabel name={item.name} icon={item.icon} color={item.color} />
      <SpentOfLimit spent={item.spent} limit={item.limit} currency={currency} />
    </div>
    <LimitBar
      label={item.name}
      spent={item.spent}
      limit={item.limit}
      currency={currency}
    />
  </li>
);
