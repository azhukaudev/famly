import { CategoryLabel } from "#/components/category-label.tsx";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "#/components/ui/card.tsx";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "#/components/ui/chart.tsx";
import { formatMoney } from "#/lib/money.ts";

import type { Analytics } from "./api.ts";
import { Pie, PieChart } from "./charts.ts";

interface Props {
  categories: Analytics["categories"];
  currency: string;
}

/** Who took what share of the budget's spends. The list is the pie's legend. */
export const CategoryCard = ({ categories, currency }: Props) => (
  <Card>
    <CardHeader>
      <CardTitle>Spends by category</CardTitle>
    </CardHeader>
    <CardContent>
      {categories.length === 0 ? (
        <p className="text-muted-foreground py-6 text-center">No spends yet</p>
      ) : (
        <div className="@container">
          <div className="grid items-center gap-x-10 gap-y-6 @2xl:grid-cols-2">
            <CategoryPie categories={categories} currency={currency} />
            <CategoryList categories={categories} currency={currency} />
          </div>
        </div>
      )}
    </CardContent>
  </Card>
);

const CategoryPie = ({ categories, currency }: Props) => {
  const slices = categories.map((item) => ({
    name: item.name ?? "Uncategorized",
    spent: item.spent,
    fill: item.color ?? "var(--muted-foreground)",
  }));

  return (
    <ChartContainer config={{}} className="aspect-auto h-64 w-full">
      <PieChart aria-label="Spends by category">
        <ChartTooltip
          isAnimationActive={false}
          content={
            <ChartTooltipContent
              hideLabel
              formatter={(value, name) =>
                `${name} · ${formatMoney(Number(value), currency)}`
              }
            />
          }
        />
        <Pie
          data={slices}
          dataKey="spent"
          nameKey="name"
          outerRadius="100%"
          startAngle={90}
          endAngle={-270}
          stroke="var(--card)"
          strokeWidth={slices.length > 1 ? 2 : 0}
          isAnimationActive={false}
        />
      </PieChart>
    </ChartContainer>
  );
};

const CategoryList = ({ categories, currency }: Props) => {
  const total = categories.reduce((sum, item) => sum + item.spent, 0);

  return (
    <ul className="grid gap-3">
      {categories.map((item) => {
        const percent = Math.round((item.spent / total) * 100);

        return (
          <li key={item.id} className="flex items-center gap-4">
            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
              <CategoryLabel
                name={item.name}
                icon={item.icon}
                color={item.color}
              />
            </span>
            <span className="flex flex-col items-end tabular-nums @sm:flex-row">
              <span className="font-medium">
                {formatMoney(item.spent, currency)}
              </span>
              <span className="text-muted-foreground w-16 text-right">
                {percent === 0 ? "<1" : percent}%
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
};
