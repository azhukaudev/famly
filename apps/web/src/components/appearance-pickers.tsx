import { Check } from "lucide-react";

import { CATEGORY_COLORS, CATEGORY_ICONS, isCategoryIcon } from "#/lib/appearance.ts";
import type { CategoryColor, CategoryIcon } from "#/lib/appearance.ts";

// Color and icon pickers shared by categories and the family avatar.

export function isCategoryColor(value: string | null): value is CategoryColor {
  return CATEGORY_COLORS.some((color) => color === value);
}

export function ColorPicker({
  value,
  onChange,
}: {
  value: CategoryColor;
  onChange: (color: CategoryColor) => void;
}) {
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-sm font-medium">Color</legend>
      <div role="radiogroup" className="flex flex-wrap gap-2">
        {CATEGORY_COLORS.map((color) => (
          <button
            key={color}
            type="button"
            role="radio"
            aria-checked={value === color}
            aria-label={color}
            onClick={() => onChange(color)}
            className="flex size-8 items-center justify-center rounded-full text-white outline-offset-2 focus-visible:outline-2"
            style={{ backgroundColor: color }}
          >
            {value === color && <Check className="size-4" aria-hidden />}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function IconPicker({
  value,
  onChange,
}: {
  value: CategoryIcon;
  onChange: (icon: CategoryIcon) => void;
}) {
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-sm font-medium">Icon</legend>
      <div role="radiogroup" className="grid grid-cols-8 gap-1">
        {Object.entries(CATEGORY_ICONS).map(([name, Icon]) => (
          <button
            key={name}
            type="button"
            role="radio"
            aria-checked={value === name}
            aria-label={name}
            title={name}
            onClick={() => {
              if (isCategoryIcon(name)) {
                onChange(name);
              }
            }}
            className="flex size-9 items-center justify-center rounded-md border border-transparent text-muted-foreground hover:bg-accent hover:text-foreground aria-checked:border-foreground aria-checked:text-foreground"
          >
            <Icon className="size-4" aria-hidden />
          </button>
        ))}
      </div>
    </fieldset>
  );
}
