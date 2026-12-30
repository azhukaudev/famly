import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import type { z } from "zod";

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
import type { TransactionKind } from "#/lib/transaction-kinds.ts";

import type { Transaction } from "./api.ts";
import { saveTransaction } from "./api.ts";
import { KindField } from "./kind-field.tsx";
import type { transactionInput } from "./schemas.ts";

interface FormProps {
  currency: string;
  categories: Category[];
  bills: Bill[];
  onDone: () => void;
}

type DialogProps = Omit<FormProps, "onDone"> & { trigger: ReactNode };

/** Starts as the given kind, which can still be changed. */
export const AddTransactionDialog = ({
  kind,
  trigger,
  ...props
}: DialogProps & { kind: TransactionKind }) => (
  <FormDialog title="Add transaction" trigger={trigger}>
    {(close) => (
      <TransactionForm
        {...props}
        start={{
          kind,
          amount: "",
          categoryId: null,
          billId: null,
          date: today(),
          note: "",
        }}
        onDone={close}
      />
    )}
  </FormDialog>
);

export const EditTransactionDialog = ({
  transaction,
  trigger,
  ...props
}: DialogProps & { transaction: Transaction }) => (
  <FormDialog title="Edit transaction" trigger={trigger}>
    {(close) => (
      <TransactionForm
        {...props}
        id={transaction.id}
        start={{
          kind: transaction.kind,
          amount: toAmountInput(transaction.amount, props.currency),
          categoryId: transaction.categoryId,
          billId: transaction.billId,
          date: transaction.date,
          note: transaction.note ?? "",
        }}
        onDone={close}
      />
    )}
  </FormDialog>
);

interface Values {
  kind: TransactionKind;
  amount: string;
  categoryId: string | null;
  billId: string | null;
  date: string;
  note: string;
}

const TransactionForm = ({
  id,
  start,
  currency,
  categories,
  bills,
  onDone,
}: FormProps & { id?: string; start: Values }) => {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async (data: z.input<typeof transactionInput>) => {
      await saveTransaction({ data });
    },
    onSuccess: async () => {
      await refreshHouseholdData(queryClient);
    },
  });

  const form = useForm({
    defaultValues: start,
    onSubmit: async ({ value: { kind, categoryId, billId, ...value } }) => {
      const amount = parseAmount(value.amount, currency);

      if (amount === null) {
        return;
      }

      const shared = {
        id,
        amount,
        date: value.date,
        note: value.note.trim() || null,
      };

      await mutation
        .mutateAsync(
          kind === "spend"
            ? { ...shared, kind, categoryId, billId }
            : { ...shared, kind },
          { onSuccess: onDone }
        )
        .catch(ignoreError);
    },
  });

  return (
    <form.Subscribe selector={({ values }) => values.kind}>
      {(kind) => (
        <DialogForm
          onSubmit={() => {
            void form.handleSubmit();
          }}
          mutation={mutation}
          submitLabel={id === undefined ? `Add ${kind}` : "Save"}
        >
          <form.Field name="kind">
            {(field) => <KindField field={field} />}
          </form.Field>

          <form.Field
            name="amount"
            validators={{
              onSubmit: ({ value }) => amountError(value, currency),
            }}
          >
            {(field) => (
              <AmountField field={field} currency={currency} startHere />
            )}
          </form.Field>

          {kind === "spend" && (
            <form.Field name="categoryId">
              {(field) => (
                <CategoryField field={field} categories={categories} />
              )}
            </form.Field>
          )}

          {kind === "spend" && bills.length > 0 && (
            <form.Field name="billId">
              {(field) => (
                <OptionalSelectField
                  field={field}
                  label="Bill"
                  nothing="None"
                  options={bills.map((bill) => ({
                    id: bill.id,
                    content: bill.name,
                  }))}
                />
              )}
            </form.Field>
          )}

          <form.Field
            name="date"
            validators={{ onSubmit: ({ value }) => dateError(value) }}
          >
            {(field) => <TextField field={field} label="Date" type="date" />}
          </form.Field>

          <form.Field name="note">
            {(field) => <NoteField field={field} />}
          </form.Field>
        </DialogForm>
      )}
    </form.Subscribe>
  );
};
