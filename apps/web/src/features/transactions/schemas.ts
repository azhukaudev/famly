import { z } from "zod";

import { dateInput } from "#/lib/schemas.ts";

const shared = {
  id: z.string().optional(),
  amount: z.number().int().positive().max(1_000_000_000_000),
  date: dateInput,
  note: z.string().trim().max(200).nullable(),
};

/** Amounts are in minor units of the household's currency (cents). */
export const transactionInput = z.discriminatedUnion("kind", [
  z.object({
    ...shared,
    kind: z.literal("spend"),
    categoryId: z.string().nullable(),
    /** The bill it pays, null for none. Only links: amount and category stay as entered. */
    billId: z.string().min(1).nullable(),
  }),
  z.object({ ...shared, kind: z.literal("income") }),
]);
