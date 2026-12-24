import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { DialogForm, FormDialog } from "#/components/form-dialog.tsx";
import { AmountField, TextField } from "#/components/form-fields.tsx";
import { amountError, parseAmount, toAmountInput } from "#/lib/money.ts";
import { refreshFamilyData } from "#/lib/queries.ts";
import { CategoryField } from "#/features/categories";
import type { Category } from "#/features/categories";

import type { Bill } from "./api.ts";
import { saveBill } from "./api.ts";

type BillDialogProps = {
  bill?: Bill;
  currency: string;
  categories: Array<Category>;
  trigger: ReactNode;
};

/** Add a bill, or edit one when `bill` is given. */
export function BillDialog({ trigger, ...props }: BillDialogProps) {
  return (
    <FormDialog title={props.bill ? "Edit bill" : "Add bill"} trigger={trigger}>
      {(close) => <BillForm {...props} onDone={close} />}
    </FormDialog>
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
      categoryId: bill?.categoryId ?? null,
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
          categoryId: value.categoryId,
        })
        .catch(() => {});
    },
  });

  return (
    <DialogForm
      onSubmit={() => void form.handleSubmit()}
      mutation={mutation}
      submitLabel={bill ? "Save" : "Add bill"}
    >
      <form.Field
        name="name"
        validators={{
          onSubmit: ({ value }) => (value.trim() === "" ? "Enter a name" : undefined),
        }}
      >
        {(field) => <TextField field={field} label="Name" maxLength={60} />}
      </form.Field>

      <form.Field
        name="amount"
        validators={{ onSubmit: ({ value }) => amountError(value, currency) }}
      >
        {(field) => <AmountField field={field} currency={currency} />}
      </form.Field>

      <form.Field name="categoryId">
        {(field) => <CategoryField field={field} categories={categories} />}
      </form.Field>
    </DialogForm>
  );
}
