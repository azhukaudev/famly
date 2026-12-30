import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { ColorPicker, IconPicker } from "#/components/appearance-pickers.tsx";
import { DialogForm, FormDialog } from "#/components/form-dialog.tsx";
import { TextField } from "#/components/form-fields.tsx";
import {
  CATEGORY_COLORS,
  isCategoryColor,
  isCategoryIcon,
} from "#/lib/appearance.ts";
import type { CategoryColor, CategoryIcon } from "#/lib/appearance.ts";
import { ignoreError } from "#/lib/errors.ts";
import { refreshHouseholdData } from "#/lib/queries.ts";

import type { Category } from "./api.ts";
import { saveCategory } from "./api.ts";

/** Add a category, or edit one when `category` is given. */
export const CategoryDialog = ({
  category,
  trigger,
}: {
  category?: Category;
  trigger: ReactNode;
}) => (
  <FormDialog
    title={category ? "Edit category" : "Add category"}
    trigger={trigger}
  >
    {(close) => <CategoryForm category={category} onDone={close} />}
  </FormDialog>
);

interface CategoryValues {
  name: string;
  color: CategoryColor;
  icon: CategoryIcon;
}

const CategoryForm = ({
  category,
  onDone,
}: {
  category?: Category;
  onDone: () => void;
}) => {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async (data: CategoryValues) => {
      await saveCategory({ data: { id: category?.id, ...data } });
    },
    onSuccess: async () => {
      await refreshHouseholdData(queryClient);
    },
  });

  const savedColor = category?.color ?? null;
  const savedIcon = category?.icon ?? null;

  const defaultValues: CategoryValues = {
    name: category?.name ?? "",
    color: isCategoryColor(savedColor) ? savedColor : CATEGORY_COLORS[0],
    icon: isCategoryIcon(savedIcon) ? savedIcon : "tag",
  };

  const form = useForm({
    defaultValues,
    onSubmit: async ({ value }) => {
      await mutation
        .mutateAsync(value, { onSuccess: onDone })
        .catch(ignoreError);
    },
  });

  return (
    <DialogForm
      onSubmit={() => {
        void form.handleSubmit();
      }}
      mutation={mutation}
      submitLabel={category ? "Save" : "Add category"}
    >
      <form.Field
        name="name"
        validators={{
          onSubmit: ({ value }) =>
            value.trim() === "" ? "Enter a name" : undefined,
        }}
      >
        {(field) => <TextField field={field} label="Name" maxLength={40} />}
      </form.Field>

      <form.Field name="color">
        {(field) => (
          <ColorPicker
            value={field.state.value}
            onChange={field.handleChange}
          />
        )}
      </form.Field>

      <form.Field name="icon">
        {(field) => (
          <IconPicker value={field.state.value} onChange={field.handleChange} />
        )}
      </form.Field>
    </DialogForm>
  );
};
