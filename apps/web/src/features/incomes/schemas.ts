import { z } from "zod";

export const incomeInput = z.object({
  id: z.string().optional(),
  /** Minor units of the household's currency (cents). */
  amount: z.number().int().positive().max(1_000_000_000_000),
  date: z.iso.date(),
  note: z.string().trim().max(200).nullable(),
});
