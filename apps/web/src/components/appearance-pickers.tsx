import { Check } from "lucide-react";
import { useId } from "react";

import { CATEGORY_COLORS, CATEGORY_ICONS, isCategoryIcon } from "#/lib/appearance.ts";
import type { CategoryColor, CategoryIcon } from "#/lib/appearance.ts";

// Color and icon pickers shared by categories and the family avatar. Native radios give one
// Tab stop per group and arrow keys between choices.

export function ColorPicker({
  value,
  onChange,
}: {
  value: CategoryColor;
  onChange: (color: CategoryColor) => void;
}) {
  const name = useId();
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-sm font-medium">Color</legend>
      <div className="flex flex-wrap gap-2">
        {CATEGORY_COLORS.map((color) => (
          <label
            key={color}
            className="flex size-8 items-center justify-center rounded-full pointer-coarse:size-11 bg-(--swatch) text-white outline-offset-2 has-focus-visible:outline-2"
            style={{ "--swatch": color }}
          >
            <input
              type="radio"
              name={name}
              value={color}
              checked={value === color}
              onChange={() => onChange(color)}
              aria-label={color}
              className="sr-only"
            />
            {value === color && <Check className="size-4" aria-hidden />}
          </label>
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
  const group = useId();
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-sm font-medium">Icon</legend>
      <div className="grid grid-cols-6 gap-1 sm:grid-cols-8 pointer-coarse:grid-cols-[repeat(auto-fill,minmax(--spacing(11),1fr))]">
        {Object.entries(CATEGORY_ICONS).map(([name, Icon]) => (
          <label
            key={name}
            title={name}
            className="flex size-9 items-center justify-center rounded-md border border-transparent pointer-coarse:size-11 text-muted-foreground outline-offset-2 hover:bg-accent hover:text-foreground has-checked:border-foreground has-checked:text-foreground has-focus-visible:outline-2"
          >
            <input
              type="radio"
              name={group}
              value={name}
              checked={value === name}
              onChange={() => {
                if (isCategoryIcon(name)) {
                  onChange(name);
                }
              }}
              aria-label={name}
              className="sr-only"
            />
            <Icon className="size-4" aria-hidden />
          </label>
        ))}
      </div>
    </fieldset>
  );
}
