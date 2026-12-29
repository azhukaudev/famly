import type { ReactNode } from "react";

/** A card that holds a table edge to edge, with roomier padding on the outer columns. */
export const TableCard = ({ children }: { children: ReactNode }) => (
  <div className="bg-card text-card-foreground [&_th]:text-muted-foreground [&_thead]:bg-muted/50 flex flex-col overflow-hidden rounded-xl border shadow-sm [&_td]:py-2.5 [&_td:first-child]:pl-4 [&_td:last-child]:pr-4 [&_th:first-child]:pl-4 [&_th:last-child]:pr-4">
    {children}
  </div>
);
