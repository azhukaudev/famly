import { z } from "zod";

import { CATEGORY_COLORS, isCategoryIcon } from "#/lib/appearance.ts";
import type { CategoryIcon } from "#/lib/appearance.ts";

/** Only what was changed. */
export const updateProfileInput = z
  .object({
    name: z.string().trim().min(1, "Enter your name").max(60),
    color: z.enum(CATEGORY_COLORS),
    icon: z.custom<CategoryIcon>(
      (value) => typeof value === "string" && isCategoryIcon(value),
      "Pick an icon",
    ),
  })
  .partial();
