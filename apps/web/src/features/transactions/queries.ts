import { infiniteQueryOptions } from "@tanstack/react-query";

import { firstPage, nextPage } from "#/lib/queries.ts";
import type { TransactionKind } from "#/lib/transaction-kinds.ts";

import { listTransactions } from "./api.ts";

export interface TransactionFilter {
  kind?: TransactionKind;
  date?: string;
}

/** The household's transactions, or only one kind's, one day's, or both. */
export const transactionsQuery = ({ kind, date }: TransactionFilter) =>
  infiniteQueryOptions({
    queryKey: ["household", "transactions", { kind, date }],
    queryFn: async ({ pageParam }) =>
      await listTransactions({ data: { kind, date, after: pageParam } }),
    initialPageParam: firstPage,
    getNextPageParam: nextPage,
  });
