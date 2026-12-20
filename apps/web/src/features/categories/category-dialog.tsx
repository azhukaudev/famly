import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { ReactNode } from "react";

import { ColorPicker, IconPicker, isCategoryColor } from "#/components/appearance-pickers.tsx";
import { FieldError } from "#/components/field-error.tsx";
import { Button } from "#/components/ui/button.tsx";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "#/components/ui/dialog.tsx";
import { Input } from "#/components/ui/input.tsx";
import { Label } from "#/components/ui/label.tsx";
import { CATEGORY_COLORS, isCategoryIcon } from "#/lib/appearance.ts";
import type { CategoryColor, CategoryIcon } from "#/lib/appearance.ts";
import { refreshFamilyData } from "#/lib/queries.ts";

import type { Category } from "./api.ts";
import { saveCategory } from "./api.ts";

/** Add a category, or edit one when `category` is given. */
export function CategoryDialog({ category, trigger }: { category?: Category; trigger: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{category ? "Edit category" : "Add category"}</DialogTitle>
        </DialogHeader>
        <CategoryForm category={category} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

type CategoryValues = { name: string; color: CategoryColor; icon: CategoryIcon };

function CategoryForm({ category, onDone }: { category?: Category; onDone: () => void }) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: (data: CategoryValues) => saveCategory({ data: { id: category?.id, ...data } }),
    onSuccess: async () => {
      await refreshFamilyData(queryClient);
      onDone();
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
      await mutation.mutateAsync(value).catch(() => {});
    },
  });

  return (
    <form
      className="grid gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <form.Field
        name="name"
        validators={{
          onSubmit: ({ value }) => (value.trim() === "" ? "Enter a name" : undefined),
        }}
      >
        {(field) => (
          <div className="grid gap-2">
            <Label htmlFor={field.name}>Name</Label>
            <Input
              id={field.name}
              value={field.state.value}
              maxLength={40}
              autoFocus
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.target.value)}
            />
            <FieldError errors={field.state.meta.errors} />
          </div>
        )}
      </form.Field>

      <form.Field name="color">
        {(field) => <ColorPicker value={field.state.value} onChange={field.handleChange} />}
      </form.Field>

      <form.Field name="icon">
        {(field) => <IconPicker value={field.state.value} onChange={field.handleChange} />}
      </form.Field>

      <FieldError errors={[mutation.error]} />

      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </DialogClose>
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(isSubmitting) => (
            <Button type="submit" disabled={isSubmitting}>
              {category ? "Save" : "Add category"}
            </Button>
          )}
        </form.Subscribe>
      </DialogFooter>
    </form>
  );
}
