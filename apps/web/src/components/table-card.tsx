import type { ReactNode } from "react";

import { Card } from "#/components/ui/card.tsx";

/**
 * A card that holds a table edge to edge, with roomier padding on the outer columns. When the card
 * is too narrow for columns, each row is a small grid of three columns instead, and the cells say
 * where they go with `@max-xl:`. Screen readers still get the column names.
 */
export function TableCard({ children }: { children: ReactNode }) {
  return (
    <Card className="@container gap-0 overflow-hidden py-0 @max-xl:[&_:is(table,tbody)]:block @max-xl:[&_td]:min-w-0 @max-xl:[&_td]:p-0 @max-xl:[&_thead]:sr-only @max-xl:[&_tr]:grid @max-xl:[&_tr]:grid-cols-[auto_minmax(0,1fr)_auto] @max-xl:[&_tr]:items-center @max-xl:[&_tr]:gap-x-3 @max-xl:[&_tr]:gap-y-1 @max-xl:[&_tr]:px-4 @max-xl:[&_tr]:py-3 @xl:[&_td]:py-2.5 @xl:[&_td:first-child]:pl-4 @xl:[&_td:last-child]:pr-4 [&_tr.cursor-pointer]:active:bg-muted/50 [&_th]:text-muted-foreground [&_th:first-child]:pl-4 [&_th:last-child]:pr-4 [&_thead]:bg-muted/50">
      {children}
    </Card>
  );
}

/** The edit and delete buttons at the end of a row. */
export function RowActions({ children }: { children: ReactNode }) {
  return (
    <div className="flex justify-end gap-1 @max-xl:-mr-2 pointer-coarse:gap-0 @max-xl:pointer-coarse:-my-2 @max-xl:pointer-coarse:-mr-3.5">
      {children}
    </div>
  );
}
