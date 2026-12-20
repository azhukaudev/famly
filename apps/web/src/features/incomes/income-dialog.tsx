import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { ReactNode } from "react";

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
import { Textarea } from "#/components/ui/textarea.tsx";
import { cleanAmountInput, parseAmount, toAmountInput, today } from "#/lib/money.ts";
import { refreshFamilyData } from "#/lib/queries.ts";

import type { Income } from "./api.ts";
import { saveIncome } from "./api.ts";

type IncomeDialogProps = {
  income?: Income;
  currency: string;
  trigger: ReactNode;
};

/** Add an income, or edit one when `income` is given. */
export function IncomeDialog({ trigger, ...props }: IncomeDialogProps) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{props.income ? "Edit income" : "Add income"}</DialogTitle>
        </DialogHeader>
        <IncomeForm {...props} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function IncomeForm({
  income,
  currency,
  onDone,
}: Omit<IncomeDialogProps, "trigger"> & { onDone: () => void }) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: (data: { amount: number; date: string; note: string }) =>
      saveIncome({ data: { id: income?.id, ...data, note: data.note || null } }),
    onSuccess: async () => {
      await refreshFamilyData(queryClient);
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
              autoFocus
              onBlur={field.handleBlur}
              onChange={(event) =>
                field.handleChange(cleanAmountInput(event.target.value, currency))
              }
            />
            <FieldError errors={field.state.meta.errors} />
          </div>
        )}
      </form.Field>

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
              {income ? "Save" : "Add income"}
            </Button>
          )}
        </form.Subscribe>
      </DialogFooter>
    </form>
  );
}
