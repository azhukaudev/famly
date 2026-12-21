import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { spendsQuery, SpendsPage } from "#/features/spends";
import { categoriesQuery } from "#/features/categories";
import { billsQuery } from "#/features/bills";

export const Route = createFileRoute("/_app/spends")({
  // ?date=YYYY-MM-DD shows one day. A bad value is dropped instead of failing the page.
  validateSearch: z.object({ date: z.iso.date().optional().catch(undefined) }),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.query({ ...spendsQuery, staleTime: "static" }),
      context.queryClient.query({ ...categoriesQuery, staleTime: "static" }),
      context.queryClient.query({ ...billsQuery, staleTime: "static" }),
    ]),
  head: () => ({ meta: [{ title: "Spends · Famly" }] }),
  component: SpendsPage,
});
