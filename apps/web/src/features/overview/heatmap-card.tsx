import { Link } from "@tanstack/react-router";
import { cn } from "cn";

import { Card, CardContent, CardHeader, CardTitle } from "#/components/ui/card.tsx";
import { Tooltip, TooltipContent, TooltipTrigger } from "#/components/ui/tooltip.tsx";
import { formatDate, formatMoney } from "#/lib/money.ts";

import type { SpendHeatmap } from "./api.ts";
import { buildHeatmap } from "./heatmap.ts";
import type { HeatDay } from "./heatmap.ts";

// GitHub's four greens.
const LEVELS = [
  "bg-muted",
  "bg-green-200",
  "bg-green-400",
  "bg-green-600",
  "bg-green-800",
] as const;

// Opens scrolled to today when a year of squares is wider than the card.
function scrollToEnd(element: HTMLDivElement | null) {
  if (element) {
    element.scrollLeft = element.scrollWidth;
  }
}

/** A square per day for the last year, darker the more was spent. */
export function HeatmapCard({ heatmap, currency }: { heatmap: SpendHeatmap; currency: string }) {
  const weeks = buildHeatmap(heatmap.today, heatmap.days);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Daily spending</CardTitle>
      </CardHeader>
      <CardContent>
        <div ref={scrollToEnd} className="overflow-x-auto pb-2">
          {/* Weeks share the card width, but never shrink below 12px, or what a finger can hit. */}
          <div className="grid auto-cols-[minmax(--spacing(3),1fr)] grid-flow-col gap-1 pointer-coarse:auto-cols-[minmax(--spacing(11),1fr)]">
            {weeks.map((week, index) => (
              <div key={week.days.find(Boolean)?.date} className="grid gap-1">
                {/* Month names overflow their column instead of widening it, leftward in the last one. */}
                <span className="relative h-4">
                  <span
                    className={cn(
                      "absolute text-xs whitespace-nowrap text-muted-foreground",
                      index === weeks.length - 1 && "right-0",
                    )}
                  >
                    {week.month}
                  </span>
                </span>
                {week.days.map((day, index) =>
                  day ? (
                    <DaySquare key={day.date} day={day} currency={currency} />
                  ) : (
                    <span key={index} className="aspect-square" />
                  ),
                )}
              </div>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function DaySquare({ day, currency }: { day: HeatDay; currency: string }) {
  const label = `${formatDate(day.date)} · ${day.total > 0 ? formatMoney(day.total, currency) : "No spends"}`;
  const square = cn("block aspect-square rounded-sm", LEVELS[day.level]);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {day.total > 0 ? (
          <Link
            to="/spends"
            search={{ date: day.date }}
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
}
