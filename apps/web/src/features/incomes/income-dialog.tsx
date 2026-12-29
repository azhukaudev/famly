import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { DialogForm, FormDialog } from "#/components/form-dialog.tsx";
import {
  AmountField,
  NoteField,
  TextField,
} from "#/components/form-fields.tsx";
import { ignoreError } from "#/lib/errors.ts";
import {
  amountError,
  dateError,
  parseAmount,
  toAmountInput,
  today,
} from "#/lib/money.ts";
import { refreshHouseholdData } from "#/lib/queries.ts";

import type { Income } from "./api.ts";
import { saveIncome } from "./api.ts";

interface IncomeDialogProps {
  income?: Income;
  currency: string;
  trigger: ReactNode;
}

/** Add an income, or edit one when `income` is given. */
export const IncomeDialog = ({ trigger, ...props }: IncomeDialogProps) => (
  <FormDialog
    title={props.income ? "Edit income" : "Add income"}
    trigger={trigger}
  >
    {(close) => <IncomeForm {...props} onDone={close} />}
  </FormDialog>
);

const IncomeForm = ({
  income,
  currency,
  onDone,
}: Omit<IncomeDialogProps, "trigger"> & { onDone: () => void }) => {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async (data: {
      amount: number;
      date: string;
      note: string;
    }) => {
      await saveIncome({
        data: { id: income?.id, ...data, note: data.note || null },
      });
    },
    onSuccess: async () => {
      await refreshHouseholdData(queryClient);
      onDone();
    },
  });

  const form = useForm({
    defaultValues: {
      amount: income ? toAmountInput(income.amount, currency) : "",
      date: income?.date ?? today(),
      note: income?.note ?? "",
    },
    onSubmit: async ({ value }) => {
      const amount = parseAmount(value.amount, currency);

      if (amount === null) {
        return;
      }

      await mutation
        .mutateAsync({
          amount,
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
      submitLabel={income ? "Save" : "Add income"}
    >
      <form.Field
        name="amount"
        validators={{ onSubmit: ({ value }) => amountError(value, currency) }}
      >
        {(field) => <AmountField field={field} currency={currency} />}
      </form.Field>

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
