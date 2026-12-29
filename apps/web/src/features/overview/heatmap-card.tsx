import { Link } from "@tanstack/react-router";
import { cn } from "cn";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "#/components/ui/card.tsx";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "#/components/ui/tooltip.tsx";
import { formatDate, formatMoney } from "#/lib/money.ts";

import type { SpendHeatmap } from "./api.ts";
import { buildHeatmap } from "./heatmap.ts";
import type { HeatDay } from "./heatmap.ts";

const LEVELS = [
  "bg-muted",
  "bg-green-200",
  "bg-green-400",
  "bg-green-600",
  "bg-green-800",
] as const;

const scrollToEnd = (element: HTMLDivElement | null) => {
  if (element) {
    element.scrollLeft = element.scrollWidth;
  }
};

/** A square per day for the last year, darker the more was spent. */
export const HeatmapCard = ({
  heatmap,
  currency,
}: {
  heatmap: SpendHeatmap;
  currency: string;
}) => {
  const weeks = buildHeatmap(heatmap.today, heatmap.days);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Daily spending</CardTitle>
      </CardHeader>
      <CardContent>
        <div ref={scrollToEnd} className="overflow-x-auto pb-2">
          <div className="grid auto-cols-[minmax(--spacing(3),1fr)] grid-flow-col gap-1">
            {weeks.map((week, index) => (
              <div key={week.days.find(Boolean)?.date} className="grid gap-1">
                <span className="relative h-4">
                  <span
                    className={cn(
                      "text-muted-foreground absolute text-xs whitespace-nowrap",
                      index === weeks.length - 1 && "right-0"
                    )}
                  >
                    {week.month}
                  </span>
                </span>
                {week.days.map((day, weekday) =>
                  day ? (
                    <DaySquare key={day.date} day={day} currency={currency} />
                  ) : (
                    <span key={weekday} className="aspect-square" />
                  )
                )}
              </div>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

const DaySquare = ({ day, currency }: { day: HeatDay; currency: string }) => {
  const label = `${formatDate(day.date)} · ${day.total > 0 ? formatMoney(day.total, currency) : "No spends"}`;
  const square = cn("block aspect-square rounded-sm", LEVELS[day.level]);

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {day.total > 0 ? (
          <Link
            to="/transactions"
            search={{ kind: "spend", date: day.date }}
            preload={false}
            aria-label={label}
            className={cn(square, "outline-offset-1 focus-visible:outline-2")}
          />
        ) : (
          <span className={square} />
        )}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
};
