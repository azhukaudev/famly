import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { DialogForm, FormDialog } from "#/components/form-dialog.tsx";
import { AmountField, NoteField, TextField } from "#/components/form-fields.tsx";
import { Label } from "#/components/ui/label.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "#/components/ui/select.tsx";
import { amountError, parseAmount, toAmountInput, today } from "#/lib/money.ts";
import { refreshFamilyData } from "#/lib/queries.ts";
import { CategoryField } from "#/features/categories";
import type { Category } from "#/features/categories";
import type { Bill } from "#/features/bills";

import type { Spend } from "./api.ts";
import { saveSpend } from "./api.ts";

// Radix Select can't use "" as a value, so "no bill" gets its own key.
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
  return (
    <FormDialog title={props.spend ? "Edit spend" : "Add spend"} trigger={trigger}>
      {(close) => <SpendForm {...props} onDone={close} />}
    </FormDialog>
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
      categoryId: spend?.categoryId ?? null,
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
          categoryId: value.categoryId,
          billId: value.billId === NO_BILL ? null : value.billId,
          date: value.date,
          note: value.note.trim(),
        })
        .catch(() => {});
    },
  });

  return (
    <DialogForm
      onSubmit={() => void form.handleSubmit()}
      mutation={mutation}
      submitLabel={spend ? "Save" : "Add spend"}
    >
      <form.Field
        name="amount"
        validators={{ onSubmit: ({ value }) => amountError(value, currency) }}
      >
        {(field) => <AmountField field={field} currency={currency} />}
      </form.Field>

      <form.Field name="categoryId">
        {(field) => <CategoryField field={field} categories={categories} />}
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
        {(field) => <TextField field={field} label="Date" type="date" />}
      </form.Field>

      <form.Field name="note">{(field) => <NoteField field={field} />}</form.Field>
    </DialogForm>
  );
}
