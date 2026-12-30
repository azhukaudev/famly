import { createContext, use, useEffect, useState } from "react";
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

const DialogIsOpen = createContext(true);

const isInToast = (target: EventTarget | null) =>
  target instanceof Element && target.closest("[data-sonner-toast]") !== null;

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
      <DialogContent
        className="max-h-dvh overflow-y-auto"
        onInteractOutside={(event) => {
          if (isInToast(event.target)) {
            event.preventDefault();
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <DialogIsOpen value={open}>
          {children(() => {
            setOpen(false);
          })}
        </DialogIsOpen>
      </DialogContent>
    </Dialog>
  );
};

/**
 * The fields, what went wrong while saving, and the buttons. It lets go of its mutation as soon as
 * its dialog closes, so a save that fails while the dialog fades out is told by a toast.
 */
export const DialogForm = ({
  onSubmit,
  mutation,
  submitLabel,
  children,
}: {
  onSubmit: () => void;
  mutation: { error: Error | null; isPending: boolean; reset: () => void };
  submitLabel: string;
  children: ReactNode;
}) => {
  const isOpen = use(DialogIsOpen);
  const { reset } = mutation;

  useEffect(() => {
    if (!isOpen) {
      reset();
    }
  }, [isOpen, reset]);

  return (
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
};
