import { ChartCard } from "#/components/chart-card.tsx";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "#/components/ui/chart.tsx";
import type { ChartConfig } from "#/components/ui/chart.tsx";
import { formatDate, formatMoney, formatShortDate } from "#/lib/money.ts";

import type { Analytics } from "./api.ts";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ReferenceLine,
  XAxis,
  YAxis,
} from "./charts.ts";
import { buildPace } from "./pace.ts";
import type { PaceOutcome } from "./pace.ts";

const chartConfig = {
  spent: { label: "Spent", color: "var(--chart-1)" },
  projected: { label: "At this pace", color: "var(--chart-1)" },
} satisfies ChartConfig;

/** Spending through a budget, and where it ends up if it goes on like this. */
export const PaceCard = ({
  analytics,
  currency,
}: {
  analytics: Analytics;
  currency: string;
}) => {
  const { budget, today, earned, toPay, days } = analytics;

  const { spent, limit, points, outcome } = buildPace({
    ...budget,
    today,
    earned,
    toPay,
    days,
  });

  const runOut =
    outcome.kind === "runs-out"
      ? points.find((point) => point.date === outcome.date)
      : undefined;

  return (
    <ChartCard
      title="Spending pace"
      stats={[
        { label: "Spent", value: formatMoney(spent, currency) },
        outcomeStat(outcome, budget.endDate, currency),
      ]}
    >
      {earned === 0 && days.length === 0 ? (
        <p className="text-muted-foreground py-6 text-center">
          No income or spends yet
        </p>
      ) : (
        <ChartContainer
          config={chartConfig}
          className="aspect-auto h-64 w-full"
        >
          <LineChart
            data={points}
            margin={{ top: 20, left: 16, right: 16 }}
            aria-label="Spending pace"
          >
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey="date"
              tickFormatter={formatShortDate}
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              minTickGap={32}
            />
            <YAxis hide niceTicks="snap125" />
            <ChartTooltip
              isAnimationActive={false}
              payloadUniqBy={(item) => item.value}
              content={
                <ChartTooltipContent
                  labelFormatter={(date) => formatDate(String(date))}
                  formatter={(value, name) =>
                    `${name} · ${formatMoney(Number(value), currency)}`
                  }
                />
              }
            />
            {limit !== null && limit > 0 && (
              <ReferenceLine
                y={limit}
                ifOverflow="extendDomain"
                stroke="var(--muted-foreground)"
                strokeWidth={1.5}
                strokeDasharray="6 4"
                label={{
                  value: `${toPay === 0 ? "Earned" : "Earned − to pay"} ${formatMoney(limit, currency)}`,
                  position:
                    outcome.kind === "over"
                      ? "insideTopRight"
                      : "insideBottomLeft",
                  fill: "var(--muted-foreground)",
                  zIndex: 0,
                  stroke: "var(--card)",
                  strokeWidth: 4,
                  paintOrder: "stroke",
                }}
              />
            )}
            <Line
              dataKey="spent"
              name="Spent"
              type="monotone"
              stroke="var(--color-spent)"
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
            <Line
              dataKey="projected"
              name="At this pace"
              type="monotone"
              stroke="var(--color-projected)"
              strokeWidth={2}
              strokeDasharray="5 4"
              dot={false}
              isAnimationActive={false}
            />
            {runOut && (
              <ReferenceDot
                x={runOut.date}
                y={runOut.projected ?? undefined}
                r={5}
                fill="var(--color-projected)"
                stroke="var(--card)"
                strokeWidth={2}
              />
            )}
          </LineChart>
        </ChartContainer>
      )}
    </ChartCard>
  );
};

const outcomeStat = (
  outcome: PaceOutcome,
  endDate: string,
  currency: string
) => {
  if (outcome.kind === "no-income") {
    return { label: "Earned", value: formatMoney(0, currency) };
  }

  if (outcome.kind === "over") {
    return {
      label: "Overspent",
      value: formatMoney(outcome.by, currency),
      destructive: true,
    };
  }

  if (outcome.kind === "runs-out") {
    return { label: "Money runs out", value: formatShortDate(outcome.date) };
  }

  return {
    label: `Left on ${formatShortDate(endDate)}`,
    value: formatMoney(outcome.left, currency),
  };
};
