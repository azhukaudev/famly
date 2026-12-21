import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { ReactNode } from "react";

import { CategoryLabel } from "#/components/category-label.tsx";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "#/components/ui/select.tsx";
import { cleanAmountInput, parseAmount, toAmountInput } from "#/lib/money.ts";
import { refreshFamilyData } from "#/lib/queries.ts";
import type { Category } from "#/features/categories";

import type { Bill } from "./api.ts";
import { saveBill } from "./api.ts";

// Radix Select can't use "" as a value, so "no category" gets its own key.
const UNCATEGORIZED = "uncategorized";

type BillDialogProps = {
  bill?: Bill;
  currency: string;
  categories: Array<Category>;
  trigger: ReactNode;
};

/** Add a bill, or edit one when `bill` is given. */
export function BillDialog({ trigger, ...props }: BillDialogProps) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{props.bill ? "Edit bill" : "Add bill"}</DialogTitle>
        </DialogHeader>
        <BillForm {...props} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function BillForm({
  bill,
  currency,
  categories,
  onDone,
}: Omit<BillDialogProps, "trigger"> & { onDone: () => void }) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: (data: { name: string; amount: number; categoryId: string | null }) =>
      saveBill({ data: { id: bill?.id, ...data } }),
    onSuccess: async () => {
      await refreshFamilyData(queryClient);
      onDone();
    },
  });

  const form = useForm({
    defaultValues: {
      name: bill?.name ?? "",
      amount: bill ? toAmountInput(bill.amount, currency) : "",
      categoryId: bill?.categoryId ?? UNCATEGORIZED,
    },
    onSubmit: async ({ value }) => {
      const amount = parseAmount(value.amount, currency);
      if (amount === null) {
        return;
      }
      await mutation
        .mutateAsync({
          name: value.name.trim(),
          amount,
          categoryId: value.categoryId === UNCATEGORIZED ? null : value.categoryId,
        })
        .catch(() => {});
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
              maxLength={60}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.target.value)}
            />
            <FieldError errors={field.state.meta.errors} />
          </div>
        )}
      </form.Field>

      <form.Field
        name="amount"
        validators={{
          onSubmit: ({ value }) =>
            parseAmount(value, currency) === null ? "Enter an amount above 0" : undefined,
        }}
      >
        {(field) => (
          <div className="grid gap-2">
            <Label htmlFor={field.name}>Amount ({currency})</Label>
            <Input
              id={field.name}
              inputMode="decimal"
              autoComplete="off"
              placeholder={toAmountInput(0, currency)}
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(event) =>
                field.handleChange(cleanAmountInput(event.target.value, currency))
              }
            />
            <FieldError errors={field.state.meta.errors} />
          </div>
        )}
      </form.Field>

      <form.Field name="categoryId">
        {(field) => (
          <div className="grid gap-2">
            <Label htmlFor={field.name}>Category</Label>
            <Select value={field.state.value} onValueChange={field.handleChange}>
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
        )}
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
              {bill ? "Save" : "Add bill"}
            </Button>
          )}
        </form.Subscribe>
      </DialogFooter>
    </form>
  );
}
