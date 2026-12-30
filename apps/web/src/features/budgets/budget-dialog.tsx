import { useForm } from "@tanstack/react-form";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { Suspense } from "react";
import type { ReactNode } from "react";
import type { z } from "zod";

import { DialogForm, FormDialog } from "#/components/form-dialog.tsx";
import { TextField } from "#/components/form-fields.tsx";
import { ignoreError } from "#/lib/errors.ts";
import { dateError } from "#/lib/money.ts";
import { refreshHouseholdData } from "#/lib/queries.ts";

import { saveBudget } from "./api.ts";
import { suggestedBudgetQuery } from "./queries.ts";
import type { budgetInput } from "./schemas.ts";

interface EditableBudget {
  id: string;
  name: string | null;
  startDate: string;
  endDate: string;
}

interface BudgetDialogProps {
  budget?: EditableBudget;
  trigger: ReactNode;
}

/** Create a budget, or edit one when `budget` is given. */
export const BudgetDialog = ({ budget, trigger }: BudgetDialogProps) => (
  <FormDialog title={budget ? "Edit budget" : "New budget"} trigger={trigger}>
    {(close) =>
      budget ? (
        <BudgetForm budget={budget} onDone={close} />
      ) : (
        <Suspense fallback={<div className="h-64" />}>
          <NewBudgetForm onDone={close} />
        </Suspense>
      )
    }
  </FormDialog>
);

const NewBudgetForm = ({ onDone }: { onDone: () => void }) => {
  const { data: suggested } = useSuspenseQuery(suggestedBudgetQuery);

  return (
    <BudgetForm
      budget={{
        name: null,
        startDate: suggested.start,
        endDate: suggested.end,
      }}
      onDone={onDone}
    />
  );
};

const BudgetForm = ({
  budget,
  onDone,
}: {
  budget: Omit<EditableBudget, "id"> & { id?: string };
  onDone: () => void;
}) => {
  const queryClient = useQueryClient();
  const router = useRouter();

  const mutation = useMutation({
    mutationFn: async (data: z.input<typeof budgetInput>) =>
      await saveBudget({ data }),
    onSuccess: async () => {
      await refreshHouseholdData(queryClient);
      await router.invalidate({
        filter: ({ routeId }) => routeId === "/_app/budgets/$budgetId",
      });
    },
  });

  const form = useForm({
    defaultValues: {
      name: budget.name ?? "",
      startDate: budget.startDate,
      endDate: budget.endDate,
    },
    onSubmit: async ({ value, formApi }) => {
      const ifChanged = (key: keyof typeof value) =>
        formApi.getFieldMeta(key)?.isDirty === true ? value[key] : undefined;

      await mutation
        .mutateAsync(
          budget.id === undefined
            ? value
            : {
                id: budget.id,
                name: ifChanged("name"),
                startDate: ifChanged("startDate"),
                endDate: ifChanged("endDate"),
              },
          { onSuccess: onDone }
        )
        .catch(ignoreError);
    },
  });

  return (
    <DialogForm
      onSubmit={() => {
        void form.handleSubmit();
      }}
      mutation={mutation}
      submitLabel={budget.id === undefined ? "Create budget" : "Save"}
    >
      <form.Field name="name">
        {(field) => (
          <TextField
            field={field}
            label="Name"
            maxLength={60}
            autoComplete="off"
            placeholder="Optional"
          />
        )}
      </form.Field>

      <div className="grid grid-cols-2 gap-4">
        <form.Field
          name="startDate"
          validators={{
            onSubmit: ({ value }) => dateError(value),
          }}
        >
          {(field) => <TextField field={field} label="Start" type="date" />}
        </form.Field>

        <form.Field
          name="endDate"
          validators={{
            onSubmit: ({ value, fieldApi }) => {
              const isBeforeStart =
                value < fieldApi.form.getFieldValue("startDate");

              return (
                dateError(value) ??
                (isBeforeStart ? "End can't be before start" : undefined)
              );
            },
          }}
        >
          {(field) => <TextField field={field} label="End" type="date" />}
        </form.Field>
      </div>
    </DialogForm>
  );
};
