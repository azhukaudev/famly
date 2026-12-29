import { CircleDashed } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { CATEGORY_ICONS, isCategoryIcon } from "#/lib/appearance.ts";

const BADGE_SIZES = {
  sm: { badge: "size-5", icon: "size-3" },
  md: { badge: "size-7", icon: "size-4" },
  nav: { badge: "size-8", icon: "size-4" },
  lg: { badge: "size-12", icon: "size-6" },
};

/** A colored circle around an icon. */
export const IconBadge = ({
  icon: Icon,
  color,
  size = "md",
}: {
  icon: LucideIcon;
  color: string;
  size?: keyof typeof BADGE_SIZES;
}) => (
  <span
    className={`inline-flex shrink-0 items-center justify-center rounded-full bg-(--badge) text-white ${BADGE_SIZES[size].badge}`}
    style={{ "--badge": color }}
  >
    <Icon className={`text-white ${BADGE_SIZES[size].icon}`} aria-hidden />
  </span>
);

/** The badge of a stored icon and color: category icons and household/user avatars. */
export const CategoryIconBadge = ({
  icon,
  color,
  size,
}: {
  icon: string | null;
  color: string | null;
  size?: keyof typeof BADGE_SIZES;
}) => (
  <IconBadge
    icon={isCategoryIcon(icon) ? CATEGORY_ICONS[icon] : CircleDashed}
    color={color ?? "var(--muted-foreground)"}
    size={size}
  />
);

/** A category's icon and name. A missing category reads as "Uncategorized". */
export const CategoryLabel = ({
  name,
  icon,
  color,
}: {
  name: string | null;
  icon: string | null;
  color: string | null;
}) => {
  if (name === null) {
    return (
      <span className="text-muted-foreground inline-flex items-center gap-2">
        <CategoryIconBadge icon={null} color={null} />
        Uncategorized
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-2">
      <CategoryIconBadge icon={icon} color={color} />
      {name}
    </span>
  );
};
