import { z } from "zod";

import { CATEGORY_COLORS, isCategoryIcon } from "#/lib/appearance.ts";

export const categoryInput = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1, "Enter a name").max(40),
  color: z.enum(CATEGORY_COLORS),
  icon: z.string().refine(isCategoryIcon, "Pick an icon"),
});
