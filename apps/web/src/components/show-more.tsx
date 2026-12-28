import type { UseSuspenseInfiniteQueryResult } from "@tanstack/react-query";

import { FieldError } from "#/components/field-error.tsx";
import { Button } from "#/components/ui/button.tsx";

type Query = Pick<
  UseSuspenseInfiniteQueryResult,
  | "error"
  | "fetchNextPage"
  | "hasNextPage"
  | "isFetching"
  | "isFetchingNextPage"
  | "isFetchNextPageError"
  | "refetch"
>;

/** Loads the next page of a list. Gone when there is none. */
export function ShowMore({ query }: { query: Query }) {
  // Read here and not in the click, or the button isn't drawn again when they change.
  const { error, hasNextPage, isFetching, isFetchingNextPage, isFetchNextPageError } = query;
  if (!hasNextPage) {
    return null;
  }

  async function showMore() {
    if (isFetchingNextPage) {
      return;
    }
    if (isFetching) {
      // Waits for the refresh that is on its way. Loading a page would cancel it.
      await query.refetch({ cancelRefetch: false });
    }
    await query.fetchNextPage();
  }

  return (
    <div className="grid justify-items-center gap-2">
      <Button variant="outline" onClick={() => void showMore()}>
        {isFetchingNextPage ? "Loading…" : "Show more"}
      </Button>
      <FieldError errors={[isFetchNextPageError && error]} />
    </div>
  );
}
