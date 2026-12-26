import { CircleDashed } from "lucide-react";

import { CATEGORY_ICONS, isCategoryIcon } from "#/lib/appearance.ts";

const BADGE_SIZES = {
  sm: { badge: "size-5", icon: "size-3" },
  md: { badge: "size-7", icon: "size-4" },
  // Fills a large sidebar menu button, so it stays centered when the sidebar shrinks to icons.
  nav: { badge: "size-8", icon: "size-4" },
  lg: { badge: "size-12", icon: "size-6" },
};

/** A colored circle with an icon: category icons and family/user avatars. */
export function CategoryIconBadge({
  icon,
  color,
  size = "md",
}: {
  icon: string | null;
  color: string | null;
  size?: keyof typeof BADGE_SIZES;
}) {
  const Icon = isCategoryIcon(icon) ? CATEGORY_ICONS[icon] : CircleDashed;
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-(--badge) text-white ${BADGE_SIZES[size].badge}`}
      style={{ "--badge": color ?? "var(--muted-foreground)" }}
    >
      <Icon className={`text-white ${BADGE_SIZES[size].icon}`} aria-hidden />
    </span>
  );
}

/** Who added something. Gives way to what is next to it, so a long name ends in "…". */
export function PersonLabel({
  name,
  icon,
  color,
}: {
  name: string | null;
  icon: string | null;
  color: string | null;
}) {
  if (name === null) {
    return "—";
  }
  return (
    <span className="flex items-center gap-2">
      <CategoryIconBadge icon={icon} color={color} size="sm" />
      <span className="truncate">{name}</span>
    </span>
  );
}

/** A category's icon and name. A missing category reads as "Uncategorized". */
export function CategoryLabel({
  name,
  icon,
  color,
}: {
  name: string | null;
  icon: string | null;
  color: string | null;
}) {
  if (name === null) {
    return (
      <span className="inline-flex items-center gap-2 text-muted-foreground">
        <CategoryIconBadge icon={null} color={null} />
        Uncategorized
      </span>
    );
  }
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <CategoryIconBadge icon={icon} color={color} />
      {name}
    </span>
  );
}
