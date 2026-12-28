import {
  QueryClient,
  QueryClientProvider,
  infiniteQueryOptions,
  useSuspenseInfiniteQuery,
} from "@tanstack/react-query";
import { Suspense } from "react";
import { expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser/context";
import { render } from "vitest-browser-react";

import { ShowMore } from "./show-more.tsx";

/** Two pages of one row. `answer` can be held back. */
const server = { first: "old", answer: Promise.resolve() };

const listQuery = infiniteQueryOptions({
  queryKey: ["list"],
  queryFn: async ({ pageParam }) => {
    await server.answer;
    return pageParam === 0 ? server.first : "second";
  },
  initialPageParam: 0,
  getNextPageParam: (_last, pages) => (pages.length < 2 ? pages.length : null),
});

function List() {
  const query = useSuspenseInfiniteQuery(listQuery);
  return (
    <>
      <p>{query.data.pages.join(", ")}</p>
      <ShowMore query={query} />
    </>
  );
}

it("lets a refresh finish before it loads the next page", async () => {
  const queryClient = new QueryClient();
  await render(
    <QueryClientProvider client={queryClient}>
      <Suspense>
        <List />
      </Suspense>
    </QueryClientProvider>,
  );
  await expect.element(page.getByText("old")).toBeVisible();

  let finish: (() => void) | undefined;
  server.answer = new Promise((resolve) => {
    finish = resolve;
  });
  server.first = "new";
  void queryClient.invalidateQueries({ queryKey: listQuery.queryKey });
  await page.getByRole("button", { name: "Show more" }).click();
  finish?.();

  await expect.element(page.getByText("new, second")).toBeVisible();
  await expect.element(page.getByRole("button")).not.toBeInTheDocument();
});
