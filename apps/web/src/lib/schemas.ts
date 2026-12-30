import { z } from "zod";

import { dateError } from "./money.ts";

export const idInput = z.object({ id: z.string() });

/** A day as "YYYY-MM-DD", from 2000 to 2099. */
export const dateInput = z.iso
  .date()
  .refine((date) => dateError(date) === undefined);
