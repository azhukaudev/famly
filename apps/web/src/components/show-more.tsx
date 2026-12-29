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
export const ShowMore = ({
  query: {
    error,
    fetchNextPage,
    hasNextPage,
    isFetching,
    isFetchingNextPage,
    isFetchNextPageError,
    refetch,
  },
}: {
  query: Query;
}) => {
  if (!hasNextPage) {
    return null;
  }

  const refreshEnds = async () => {
    await refetch({ cancelRefetch: false });
  };

  const showMore = async () => {
    if (isFetchingNextPage) {
      return;
    }

    if (isFetching) {
      await refreshEnds();
    }

    await fetchNextPage();
  };

  return (
    <div className="grid justify-items-center gap-2">
      <Button
        variant="outline"
        onClick={() => {
          void showMore();
        }}
      >
        {isFetchingNextPage ? "Loading…" : "Show more"}
      </Button>
      <FieldError errors={[isFetchNextPageError && error]} />
    </div>
  );
};
