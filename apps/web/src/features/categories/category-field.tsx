import { CategoryLabel } from "#/components/category-label.tsx";
import { Label } from "#/components/ui/label.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "#/components/ui/select.tsx";

import type { Category } from "./api.ts";

// Radix Select can't use null as a value, so "no category" gets its own key.
const UNCATEGORIZED = "uncategorized";

/** Picks one of the family's categories, or none (null). */
export function CategoryField({
  field,
  categories,
}: {
  field: {
    name: string;
    state: { value: string | null };
    handleChange: (value: string | null) => void;
  };
  categories: Array<Category>;
}) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={field.name}>Category</Label>
      <Select
        value={field.state.value ?? UNCATEGORIZED}
        onValueChange={(value) => field.handleChange(value === UNCATEGORIZED ? null : value)}
      >
        <SelectTrigger id={field.name} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={UNCATEGORIZED}>
            <CategoryLabel name={null} icon={null} color={null} />
          </SelectItem>
          {categories.map((category) => (
            <SelectItem key={category.id} value={category.id}>
              <CategoryLabel {...category} />
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
