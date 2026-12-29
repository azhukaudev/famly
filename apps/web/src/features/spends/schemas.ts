import { z } from "zod";

export const spendInput = z.object({
  id: z.string().optional(),
  /** Minor units of the household's currency (cents). */
  amount: z.number().int().positive().max(1_000_000_000_000),
  categoryId: z.string().nullable(),
  date: z.iso.date(),
  note: z.string().trim().max(200).nullable(),
  /**
   * The bill it pays, null for none. Left out = keep the current link (an older tab's edit). Only
   * links: amount and category stay as entered.
   */
  billId: z.string().min(1).nullable().optional(),
});
