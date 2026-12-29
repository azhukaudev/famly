import { createFileRoute } from "@tanstack/react-router";

import {
  periodsQuery,
  suggestedPeriodQuery,
  PeriodsPage,
} from "#/features/periods";
import { ignoreError } from "#/lib/errors.ts";

export const Route = createFileRoute("/_app/periods/")({
  loader: async ({ context }) =>
    await Promise.all([
      context.queryClient.query({ ...periodsQuery, staleTime: "static" }),
      context.queryClient.query(suggestedPeriodQuery).catch(ignoreError),
    ]),
  head: () => ({ meta: [{ title: "Periods · Famly" }] }),
  component: PeriodsPage,
});
