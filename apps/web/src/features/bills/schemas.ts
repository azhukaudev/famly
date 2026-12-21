import { z } from "zod";

// Minor units of the family's currency, like spends.
const amount = z.number().int().positive().max(1_000_000_000_000);

export const billInput = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1, "Enter a name").max(60),
  amount,
  categoryId: z.string().nullable(),
});

/** This period's amounts. Null = the bill's usual amount. */
export const periodBillsInput = z.object({
  periodId: z.string(),
  bills: z.array(z.object({ billId: z.string(), amount: amount.nullable() })).max(500),
});

export const payBillInput = z.object({ billId: z.string() });
