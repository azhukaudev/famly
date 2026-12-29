import type { ComponentProps } from "react";

import { CategoryLabel } from "#/components/category-label.tsx";
import { OptionalSelectField } from "#/components/form-fields.tsx";

import type { Category } from "./api.ts";

/** Picks one of the household's categories, or none (null). */
export const CategoryField = ({
  field,
  categories,
}: {
  field: ComponentProps<typeof OptionalSelectField>["field"];
  categories: Category[];
}) => (
  <OptionalSelectField
    field={field}
    label="Category"
    nothing={<CategoryLabel name={null} icon={null} color={null} />}
    options={categories.map((category) => ({
      id: category.id,
      content: <CategoryLabel {...category} />,
    }))}
  />
);
