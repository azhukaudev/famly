import { z } from "zod";

import { CATEGORY_COLORS, isCategoryIcon } from "#/lib/appearance.ts";
import type { CategoryIcon } from "#/lib/appearance.ts";
import { isCurrencyCode } from "#/lib/money.ts";

export const createFamilyInput = z.object({
  name: z.string().trim().min(1, "Enter a family name").max(60),
  currency: z.string().refine(isCurrencyCode, "Pick a currency"),
});

/** Only what was changed. */
export const updateFamilyInput = z
  .object({
    name: z.string().trim().min(1, "Enter a family name").max(60),
    color: z.enum(CATEGORY_COLORS),
    icon: z.custom<CategoryIcon>(
      (value) => typeof value === "string" && isCategoryIcon(value),
      "Pick an icon",
    ),
  })
  .partial();

export const joinFamilyInput = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{8}$/, "Invite codes are 8 letters and numbers"),
});
