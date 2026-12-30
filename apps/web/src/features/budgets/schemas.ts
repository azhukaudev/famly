import { z } from "zod";

import { dateInput } from "#/lib/schemas.ts";

const fields = z.object({
  name: z.string().trim().max(60).nullable(),
  startDate: dateInput,
  endDate: dateInput,
});

/**
 * Both dates are inclusive. An edit has only what the person changed, as someone else may have
 * changed the rest.
 */
export const budgetInput = z.union([
  fields.partial().extend({ id: z.string() }),
  fields.extend({ id: z.undefined().optional() }),
]);

export const budgetLimitsInput = z.object({
  budgetId: z.string(),
  limits: z
    .array(
      z.object({
        categoryId: z.string(),
        /** Minor units of the household currency; null = no limit. */
        amount: z.number().int().positive().max(1_000_000_000_000).nullable(),
      })
    )
    .max(500),
});
