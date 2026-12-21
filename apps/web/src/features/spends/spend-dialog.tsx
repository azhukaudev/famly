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
import { Textarea } from "#/components/ui/textarea.tsx";
import { cleanAmountInput, parseAmount, toAmountInput, today } from "#/lib/money.ts";
import { refreshFamilyData } from "#/lib/queries.ts";
import type { Category } from "#/features/categories";
import type { Bill } from "#/features/bills";

import type { Spend } from "./api.ts";
import { saveSpend } from "./api.ts";

// Radix Select can't use "" as a value, so "no category" and "no bill" get their own keys.
const UNCATEGORIZED = "uncategorized";
const NO_BILL = "none";

type SpendDialogProps = {
  spend?: Spend;
  currency: string;
  categories: Array<Category>;
  bills: Array<Bill>;
  trigger: ReactNode;
};

/** Add a spend, or edit one when `spend` is given. */
export function SpendDialog({ trigger, ...props }: SpendDialogProps) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{props.spend ? "Edit spend" : "Add spend"}</DialogTitle>
        </DialogHeader>
        <SpendForm {...props} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function SpendForm({
  spend,
  currency,
  categories,
  bills,
  onDone,
}: Omit<SpendDialogProps, "trigger"> & { onDone: () => void }) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: (data: {
      amount: number;
      categoryId: string | null;
      billId: string | null;
      date: string;
      note: string;
    }) => saveSpend({ data: { id: spend?.id, ...data, note: data.note || null } }),
    onSuccess: async () => {
      await refreshFamilyData(queryClient);
      onDone();
    },
  });

  const form = useForm({
    defaultValues: {
      amount: spend ? toAmountInput(spend.amount, currency) : "",
      categoryId: spend?.categoryId ?? UNCATEGORIZED,
      billId: spend?.billId ?? NO_BILL,
      date: spend?.date ?? today(),
      note: spend?.note ?? "",
    },
    onSubmit: async ({ value }) => {
      const amount = parseAmount(value.amount, currency);
      if (amount === null) {
        return;
      }
      await mutation
        .mutateAsync({
          amount,
          categoryId: value.categoryId === UNCATEGORIZED ? null : value.categoryId,
          billId: value.billId === NO_BILL ? null : value.billId,
          date: value.date,
          note: value.note.trim(),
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

      {bills.length > 0 && (
        <form.Field name="billId">
          {(field) => (
            <div className="grid gap-2">
              <Label htmlFor={field.name}>Bill</Label>
              <Select value={field.state.value} onValueChange={field.handleChange}>
                <SelectTrigger id={field.name} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_BILL}>None</SelectItem>
                  {bills.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </form.Field>
      )}

      <form.Field
        name="date"
        validators={{ onSubmit: ({ value }) => (value === "" ? "Pick a date" : undefined) }}
      >
        {(field) => (
          <div className="grid gap-2">
            <Label htmlFor={field.name}>Date</Label>
            <Input
              id={field.name}
              type="date"
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.target.value)}
            />
            <FieldError errors={field.state.meta.errors} />
          </div>
        )}
      </form.Field>

      <form.Field name="note">
        {(field) => (
          <div className="grid gap-2">
            <Label htmlFor={field.name}>Note</Label>
            <Textarea
              id={field.name}
              maxLength={200}
              rows={3}
              className="max-h-40"
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.target.value)}
            />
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
              {spend ? "Save" : "Add spend"}
            </Button>
          )}
        </form.Subscribe>
      </DialogFooter>
    </form>
  );
}
