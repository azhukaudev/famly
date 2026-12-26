import { cn } from "cn";
import type { ReactNode } from "react";

import { Card, CardContent, CardHeader, CardTitle } from "#/components/ui/card.tsx";

export type ChartStat = { label: string; value: string; destructive?: boolean };

/** A chart under a ruled header: the title, then its key numbers in boxes on the right. */
export function ChartCard({
  title,
  stats,
  children,
}: {
  title: string;
  stats: ReadonlyArray<ChartStat>;
  children: ReactNode;
}) {
  return (
    <Card className="gap-0 py-0">
      <CardHeader className="block border-b p-0!">
        {/* Sized by the card, which the sidebar narrows, not by the screen. */}
        <div className="flex flex-col @2xl/card-header:flex-row">
          <div className="flex flex-1 items-center px-4 py-5 sm:px-6">
            <CardTitle>{title}</CardTitle>
          </div>
          <dl className="flex">
            {stats.map((stat) => (
              <div
                key={stat.label}
                className="flex min-w-0 flex-1 flex-col justify-center gap-1 border-t px-4 py-4 sm:px-6 even:border-l @2xl/card-header:flex-none @2xl/card-header:border-t-0 @2xl/card-header:border-l @2xl/card-header:px-8 @2xl/card-header:py-6"
              >
                <dt className="text-xs text-muted-foreground">{stat.label}</dt>
                <dd
                  className={cn(
                    "text-lg leading-none font-bold [overflow-wrap:anywhere] @2xl/card-header:text-3xl",
                    stat.destructive && "text-destructive",
                  )}
                >
                  {stat.value}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </CardHeader>
      <CardContent className="px-2 py-4 sm:p-6">{children}</CardContent>
    </Card>
  );
}
