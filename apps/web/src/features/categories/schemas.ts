import { z } from "zod";

import { CATEGORY_COLORS, isCategoryIcon } from "#/lib/appearance.ts";
import type { CategoryIcon } from "#/lib/appearance.ts";

export const categoryInput = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1, "Enter a name").max(40),
  color: z.enum(CATEGORY_COLORS),
  icon: z.custom<CategoryIcon>(
    (value) => typeof value === "string" && isCategoryIcon(value),
    "Pick an icon",
  ),
});
