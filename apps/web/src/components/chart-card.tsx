import { cn } from "cn";
import type { ReactNode } from "react";

import { CardTitle } from "#/components/ui/card.tsx";

export interface ChartStat {
  label: string;
  value: string;
  destructive?: boolean;
}

/** A chart under a ruled header: the title, then its key numbers in boxes on the right. */
export const ChartCard = ({
  title,
  stats,
  children,
}: {
  title: string;
  stats: readonly ChartStat[];
  children: ReactNode;
}) => (
  <div className="bg-card text-card-foreground flex flex-col rounded-xl border shadow-sm">
    <div className="@container/card-header border-b">
      <div className="flex flex-col @2xl/card-header:flex-row">
        <div className="flex flex-1 items-center px-6 py-5">
          <CardTitle>{title}</CardTitle>
        </div>
        <dl className="flex">
          {stats.map((stat) => (
            <div
              key={stat.label}
              className="flex min-w-0 flex-1 flex-col justify-center gap-1 border-t px-6 py-4 even:border-l @2xl/card-header:flex-none @2xl/card-header:border-t-0 @2xl/card-header:border-l @2xl/card-header:px-8 @2xl/card-header:py-6"
            >
              <dt className="text-muted-foreground text-xs">{stat.label}</dt>
              <dd
                className={cn(
                  "text-lg leading-none font-bold [overflow-wrap:anywhere] @2xl/card-header:text-3xl",
                  stat.destructive === true && "text-destructive"
                )}
              >
                {stat.value}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
    <div className="px-2 py-4 sm:p-6">{children}</div>
  </div>
);
