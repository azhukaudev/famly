import type { ReactNode } from "react";

import { Card } from "#/components/ui/card.tsx";

/** A card that holds a table edge to edge, with roomier padding on the outer columns. */
export function TableCard({ children }: { children: ReactNode }) {
  return (
    <Card className="gap-0 overflow-hidden py-0 [&_td]:py-2.5 [&_td:first-child]:pl-4 [&_td:last-child]:pr-4 [&_th]:text-muted-foreground [&_th:first-child]:pl-4 [&_th:last-child]:pr-4 [&_thead]:bg-muted/50">
      {children}
    </Card>
  );
}
