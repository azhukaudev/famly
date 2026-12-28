import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useMachine } from "@xstate/react";
import { useLayoutEffect } from "react";
import { fromPromise } from "xstate";

import { amountChanges, amountField, amountFieldsMachine } from "./amount-fields.machine.ts";
import { refreshFamilyData } from "./queries.ts";

/** Connects `amountFieldsMachine`, which has the rules, to the inputs and the server. */
export function useAmountFields({
  saved,
  fetchedAt,
  currency,
  save,
}: {
  /** The saved amount of every field, by id. Null = an empty field. */
  saved: ReadonlyMap<string, number | null>;
  /** When `saved` was fetched. */
  fetchedAt: number;
  currency: string;
  save: (changes: Array<{ id: string; amount: number | null }>) => Promise<void>;
}) {
  const queryClient = useQueryClient();
  const { mutateAsync } = useMutation({
    mutationFn: save,
    // Also after an error: it may have been saved, with only the answer lost. Not returned, so the
    // save doesn't wait for it.
    onSettled: () => {
      void refreshFamilyData(queryClient);
    },
  });
  const [{ context, value }, send] = useMachine(
    amountFieldsMachine.provide({
      actors: { save: fromPromise(({ input }) => mutateAsync(input)) },
    }),
    { input: { saved, fetchedAt, currency } },
  );
  // Before the browser paints, so an old amount is never seen.
  useLayoutEffect(() => send({ type: "fetched", saved, fetchedAt }), [send, saved, fetchedAt]);

  const changes = amountChanges(context);
  const invalidText = changes.find(({ invalid }) => invalid)?.text;

  return {
    field: (id: string) => {
      const { text, amount, invalid } = amountField(context, id);
      return {
        amount,
        input: {
          inputMode: "decimal",
          autoComplete: "off",
          value: text,
          "aria-invalid": invalid,
          onFocus: () => send({ type: "enter", id }),
          onChange: (event: { target: { value: string } }) =>
            send({ type: "type", id, text: event.target.value }),
          onBlur: () => send({ type: "leave", id }),
        } as const,
      };
    },
    /** The first text that can't be read as an amount. */
    invalidText,
    canSave: value === "editing" && changes.length > 0 && invalidText === undefined,
    submit: () => send({ type: "submit" }),
    /** Why the last save failed, while there is still something to save. */
    error: changes.length > 0 && context.error instanceof Error ? context.error : null,
  };
}
