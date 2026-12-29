import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { DialogForm, FormDialog } from "#/components/form-dialog.tsx";
import {
  AmountField,
  NoteField,
  OptionalSelectField,
  TextField,
} from "#/components/form-fields.tsx";
import type { Bill } from "#/features/bills";
import { CategoryField } from "#/features/categories";
import type { Category } from "#/features/categories";
import { ignoreError } from "#/lib/errors.ts";
import {
  amountError,
  dateError,
  parseAmount,
  toAmountInput,
  today,
} from "#/lib/money.ts";
import { refreshHouseholdData } from "#/lib/queries.ts";

import type { Spend } from "./api.ts";
import { saveSpend } from "./api.ts";

interface SpendDialogProps {
  spend?: Spend;
  currency: string;
  categories: Category[];
  bills: Bill[];
  trigger: ReactNode;
}

/** Add a spend, or edit one when `spend` is given. */
export const SpendDialog = ({ trigger, ...props }: SpendDialogProps) => (
  <FormDialog
    title={props.spend ? "Edit spend" : "Add spend"}
    trigger={trigger}
  >
    {(close) => <SpendForm {...props} onDone={close} />}
  </FormDialog>
);

const SpendForm = ({
  spend,
  currency,
  categories,
  bills,
  onDone,
}: Omit<SpendDialogProps, "trigger"> & { onDone: () => void }) => {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async (data: {
      amount: number;
      categoryId: string | null;
      billId: string | null;
      date: string;
      note: string;
    }) => {
      await saveSpend({
        data: { id: spend?.id, ...data, note: data.note || null },
      });
    },
    onSuccess: async () => {
      await refreshHouseholdData(queryClient);
      onDone();
    },
  });

  const form = useForm({
    defaultValues: {
      amount: spend ? toAmountInput(spend.amount, currency) : "",
      categoryId: spend?.categoryId ?? null,
      billId: spend?.billId ?? null,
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
          billId: value.billId,
          date: value.date,
          note: value.note.trim(),
        })
        .catch(ignoreError);
    },
  });

  return (
    <DialogForm
      onSubmit={() => {
        void form.handleSubmit();
      }}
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
            <OptionalSelectField
              field={field}
              label="Bill"
              nothing="None"
              options={bills.map(({ id, name }) => ({ id, content: name }))}
            />
          )}
        </form.Field>
      )}

      <form.Field
        name="date"
        validators={{
          onSubmit: ({ value }) => dateError(value),
        }}
      >
        {(field) => <TextField field={field} label="Date" type="date" />}
      </form.Field>

      <form.Field name="note">
        {(field) => <NoteField field={field} />}
      </form.Field>
    </DialogForm>
  );
};
