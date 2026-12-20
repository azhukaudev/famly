import type { CategoryColor, CategoryIcon } from "#/lib/appearance.ts";

/** Categories every new family starts with. */
export const DEFAULT_CATEGORIES: Array<{
  name: string;
  icon: CategoryIcon;
  color: CategoryColor;
}> = [
  { name: "Groceries", icon: "shopping-cart", color: "#22c55e" },
  { name: "Eating out", icon: "utensils", color: "#f97316" },
  { name: "Home", icon: "house", color: "#3b82f6" },
  { name: "Transport", icon: "car", color: "#64748b" },
  { name: "Health", icon: "heart-pulse", color: "#ef4444" },
  { name: "Fun", icon: "party-popper", color: "#8b5cf6" },
];
