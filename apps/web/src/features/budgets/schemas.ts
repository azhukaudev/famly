import { z } from "zod";

export const budgetInput = z
  .object({
    id: z.string().optional(),
    name: z.string().trim().max(60).nullable(),
    /** "YYYY-MM-DD", both inclusive. */
    startDate: z.iso.date(),
    endDate: z.iso.date(),
  })
  .refine((data) => data.startDate <= data.endDate, {
    error: "End can't be before start",
    path: ["endDate"],
  });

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
