import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Suspense, useState } from "react";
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
  const [open, setOpen] = useState(false);
  const onDone = () => setOpen(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{period ? "Edit period" : "New period"}</DialogTitle>
        </DialogHeader>
        {period ? (
          <PeriodForm period={period} onDone={onDone} />
        ) : (
          <Suspense fallback={<div className="h-64" />}>
            <NewPeriodForm onDone={onDone} />
          </Suspense>
        )}
      </DialogContent>
    </Dialog>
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
    <form
      className="grid gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <form.Field name="name">
        {(field) => (
          <div className="grid gap-2">
            <Label htmlFor={field.name}>Name</Label>
            <Input
              id={field.name}
              maxLength={60}
              autoComplete="off"
              placeholder="Optional"
              value={field.state.value}
              autoFocus
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.target.value)}
            />
          </div>
        )}
      </form.Field>

      <div className="grid grid-cols-2 gap-4">
        <form.Field
          name="startDate"
          validators={{ onSubmit: ({ value }) => (value === "" ? "Pick a date" : undefined) }}
        >
          {(field) => (
            <div className="grid gap-2">
              <Label htmlFor={field.name}>Start</Label>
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
          {(field) => (
            <div className="grid gap-2">
              <Label htmlFor={field.name}>End</Label>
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
      </div>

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
              {period.id ? "Save" : "Create period"}
            </Button>
          )}
        </form.Subscribe>
      </DialogFooter>
    </form>
  );
}
