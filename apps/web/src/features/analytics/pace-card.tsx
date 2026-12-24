import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts";

import { ChartCard } from "#/components/chart-card.tsx";
import type { ChartStat } from "#/components/chart-card.tsx";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "#/components/ui/chart.tsx";
import type { ChartConfig } from "#/components/ui/chart.tsx";
import { formatDate, formatMoney, formatShortDate } from "#/lib/money.ts";

import type { Analytics } from "./api.ts";
import { buildPace } from "./pace.ts";
import type { PaceOutcome } from "./pace.ts";

const chartConfig = {
  spent: { label: "Spent", color: "var(--chart-1)" },
  projected: { label: "At this pace", color: "var(--chart-1)" },
} satisfies ChartConfig;

/** Spending through the current period, and where it ends up if it goes on like this. */
export function PaceCard({ analytics, currency }: { analytics: Analytics; currency: string }) {
  const { period, today, earned, toPay, days } = analytics;
  const { limit, points, outcome } = buildPace({ ...period, today, earned, toPay, days });
  const spent = points.find((point) => point.date === today)?.spent ?? 0;
  const runOut =
    outcome.kind === "runs-out" ? points.find((point) => point.date === outcome.date) : undefined;

  return (
    <ChartCard
      title="Spending pace"
      stats={[
        { label: "Spent", value: formatMoney(spent, currency) },
        outcomeStat(outcome, period.endDate, currency),
      ]}
    >
      {earned === 0 && days.length === 0 ? (
        // Without any money there is no scale to draw.
        <p className="py-6 text-center text-muted-foreground">No income or spends yet</p>
      ) : (
        <ChartContainer config={chartConfig} className="aspect-auto h-64 w-full">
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
              // Both lines hold today, with the same amount: show it once.
              payloadUniqBy={(item) => item.value}
              content={
                <ChartTooltipContent
                  labelFormatter={(date) => formatDate(String(date))}
                  formatter={(value, name) => `${name} · ${formatMoney(Number(value), currency)}`}
                />
              }
            />
            {limit !== null && limit > 0 && (
              <ReferenceLine
                y={limit}
                // Keeps the limit in view however little is spent.
                ifOverflow="extendDomain"
                stroke="var(--muted-foreground)"
                strokeWidth={1.5}
                strokeDasharray="6 4"
                label={{
                  value: `${toPay === 0 ? "Earned" : "Earned − to pay"} ${formatMoney(limit, currency)}`,
                  // The side the lines keep clear of: above, or below once they are over it.
                  position: outcome.kind === "over" ? "insideTopRight" : "insideBottomLeft",
                  fill: "var(--muted-foreground)",
                  // Under the lines, over the grid. The outline keeps the grid off the text.
                  zIndex: 0,
                  stroke: "var(--card)",
                  strokeWidth: 4,
                  paintOrder: "stroke",
                }}
              />
            )}
            {/* Monotone curves never dip or overshoot, so a running total stays one. */}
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
}

/** The card's answer: when the money ends, or what is left if it doesn't. */
function outcomeStat(outcome: PaceOutcome, endDate: string, currency: string): ChartStat {
  switch (outcome.kind) {
    case "no-income":
      return { label: "Earned", value: formatMoney(0, currency) };
    case "over":
      return {
        label: "Overspent",
        value: formatMoney(outcome.by, currency),
        destructive: true,
      };
    case "runs-out":
      return { label: "Money runs out", value: formatShortDate(outcome.date) };
    case "lasts":
      return {
        label: `Left on ${formatShortDate(endDate)}`,
        value: formatMoney(outcome.left, currency),
      };
  }
}
