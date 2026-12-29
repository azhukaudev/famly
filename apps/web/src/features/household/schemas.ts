import { z } from "zod";

import { CATEGORY_COLORS, isCategoryIcon } from "#/lib/appearance.ts";
import { isCurrencyCode } from "#/lib/money.ts";

export const createHouseholdInput = z.object({
  name: z.string().trim().min(1, "Enter a household name").max(60),
  currency: z.string().refine(isCurrencyCode, "Pick a currency"),
});

/** Only what was changed. */
export const updateHouseholdInput = z
  .object({
    name: z.string().trim().min(1, "Enter a household name").max(60),
    color: z.enum(CATEGORY_COLORS),
    icon: z.string().refine(isCategoryIcon, "Pick an icon"),
  })
  .partial();

export const joinHouseholdInput = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{8}$/u, "Invite codes are 8 letters and numbers"),
});
