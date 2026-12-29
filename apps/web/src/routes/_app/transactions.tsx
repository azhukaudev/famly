import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { billsQuery } from "#/features/bills";
import { categoriesQuery } from "#/features/categories";
import { TransactionsPage, transactionsQuery } from "#/features/transactions";
import { TRANSACTION_KINDS } from "#/lib/transaction-kinds.ts";

export const Route = createFileRoute("/_app/transactions")({
  /**
   * ?kind=spend shows one kind, ?date=YYYY-MM-DD one day. A bad value is dropped instead of failing
   * the page.
   */
  validateSearch: z.object({
    kind: z.enum(TRANSACTION_KINDS).optional().catch(undefined),
    date: z.iso.date().optional().catch(undefined),
  }),
  loaderDeps: ({ search }) => ({ kind: search.kind, date: search.date }),
  loader: async ({ context, deps }) =>
    await Promise.all([
      context.queryClient.infiniteQuery({
        ...transactionsQuery(deps),
        staleTime: "static",
      }),
      context.queryClient.query({ ...categoriesQuery, staleTime: "static" }),
      context.queryClient.query({ ...billsQuery, staleTime: "static" }),
    ]),
  head: () => ({ meta: [{ title: "Transactions · Famly" }] }),
  component: TransactionsPage,
});
