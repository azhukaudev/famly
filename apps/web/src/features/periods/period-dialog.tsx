import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Suspense } from "react";
import type { ReactNode } from "react";

import { DialogForm, FormDialog } from "#/components/form-dialog.tsx";
import { TextField } from "#/components/form-fields.tsx";
import { refreshFamilyData } from "#/lib/queries.ts";
import { savePeriod } from "./api.ts";
import { suggestedPeriodQuery } from "./queries.ts";

type EditablePeriod = { id: string; name: string | null; startDate: string; endDate: string };

type PeriodDialogProps = {
  period?: EditablePeriod;
  trigger: ReactNode;
};

/** Create a period, or edit one when `period` is given. */
export function PeriodDialog({ period, trigger }: PeriodDialogProps) {
  return (
    <FormDialog title={period ? "Edit period" : "New period"} trigger={trigger}>
      {(close) =>
        period ? (
          <PeriodForm period={period} onDone={close} />
        ) : (
          <Suspense fallback={<div className="h-64" />}>
            <NewPeriodForm onDone={close} />
          </Suspense>
        )
      }
    </FormDialog>
  );
}

function NewPeriodForm({ onDone }: { onDone: () => void }) {
  const { data: suggested } = useSuspenseQuery(suggestedPeriodQuery);
  return (
    <PeriodForm
      period={{ name: null, startDate: suggested.start, endDate: suggested.end }}
      onDone={onDone}
    />
  );
}

function PeriodForm({
  period,
  onDone,
}: {
  period: Omit<EditablePeriod, "id"> & { id?: string };
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: (data: { name: string; startDate: string; endDate: string }) =>
      savePeriod({ data: { id: period.id, ...data, name: data.name || null } }),
    onSuccess: async () => {
      await refreshFamilyData(queryClient);
      onDone();
    },
  });

  const form = useForm({
    defaultValues: {
      name: period.name ?? "",
      startDate: period.startDate,
      endDate: period.endDate,
    },
    onSubmit: async ({ value }) => {
      await mutation
        .mutateAsync({
          name: value.name.trim(),
          startDate: value.startDate,
          endDate: value.endDate,
        })
        .catch(() => {});
    },
  });

  return (
    <DialogForm
      onSubmit={() => void form.handleSubmit()}
      mutation={mutation}
      submitLabel={period.id ? "Save" : "Create period"}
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
          validators={{ onSubmit: ({ value }) => (value === "" ? "Pick a date" : undefined) }}
        >
          {(field) => <TextField field={field} label="Start" type="date" />}
        </form.Field>

        <form.Field
          name="endDate"
          validators={{
            onSubmit: ({ value, fieldApi }) => {
              if (value === "") {
                return "Pick a date";
              }
              return value < fieldApi.form.getFieldValue("startDate")
                ? "End can't be before start"
                : undefined;
            },
          }}
        >
          {(field) => <TextField field={field} label="End" type="date" />}
        </form.Field>
      </div>
    </DialogForm>
  );
}
