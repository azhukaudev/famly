import { z } from "zod";

export const spendInput = z.object({
  id: z.string().optional(),
  // Minor units of the family's currency (cents).
  amount: z.number().int().positive().max(1_000_000_000_000),
  categoryId: z.string().nullable(),
  date: z.iso.date(),
  note: z.string().trim().max(200).nullable(),
});
