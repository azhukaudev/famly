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

/** A dialog around a `DialogForm`, which calls `close` once it's saved. */
export const FormDialog = ({
  title,
  trigger,
  children,
}: {
  title: string;
  trigger: ReactNode;
  children: (close: () => void) => ReactNode;
}) => {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-dvh overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        {children(() => {
          setOpen(false);
        })}
      </DialogContent>
    </Dialog>
  );
};

/** The fields, what went wrong while saving, and the buttons. */
export const DialogForm = ({
  onSubmit,
  mutation,
  submitLabel,
  children,
}: {
  onSubmit: () => void;
  mutation: { error: Error | null; isPending: boolean };
  submitLabel: string;
  children: ReactNode;
}) => (
  <form
    className="grid gap-5"
    onSubmit={(event) => {
      event.preventDefault();
      onSubmit();
    }}
  >
    {children}

    <FieldError errors={[mutation.error]} />

    <DialogFooter>
      <DialogClose asChild>
        <Button type="button" variant="outline">
          Cancel
        </Button>
      </DialogClose>
      <Button type="submit" disabled={mutation.isPending}>
        {submitLabel}
      </Button>
    </DialogFooter>
  </form>
);
