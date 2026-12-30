import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useMachine } from "@xstate/react";
import { useLayoutEffect } from "react";
import { fromPromise } from "xstate";

import {
  amountChanges,
  amountField,
  amountFieldsMachine,
} from "./amount-fields.machine.ts";
import { refreshHouseholdData } from "./queries.ts";

/** Connects `amountFieldsMachine`, which has the rules, to the inputs and the server. */
export const useAmountFields = ({
  saved,
  fetchedAt,
  currency,
  save,
  lostChangeText,
}: {
  /** The saved amount of every field, by id. Null = an empty field. */
  saved: ReadonlyMap<string, number | null>;
  /** When `saved` was fetched. */
  fetchedAt: number;
  currency: string;
  save: (changes: { id: string; amount: number | null }[]) => Promise<void>;
  /** What to say when someone deletes a field that this person had changed. */
  lostChangeText: string;
}) => {
  const queryClient = useQueryClient();

  const { mutateAsync } = useMutation({
    mutationFn: save,
    onSettled: () => {
      void refreshHouseholdData(queryClient);
    },
  });

  const [{ context, value }, send] = useMachine(
    amountFieldsMachine.provide({
      actors: {
        save: fromPromise(async ({ input }) => {
          await mutateAsync(input);
        }),
      },
    }),
    { input: { saved, fetchedAt, currency } }
  );

  useLayoutEffect(() => {
    send({ type: "fetched", saved, fetchedAt });
  }, [send, saved, fetchedAt]);

  const changes = amountChanges(context);
  const invalidText = changes.find(({ invalid }) => invalid)?.text;

  return {
    invalidText,
    field: (id: string) => {
      const { text, amount, invalid } = amountField(context, id);

      return {
        amount,
        input: {
          inputMode: "decimal",
          autoComplete: "off",
          value: text,
          "aria-invalid": invalid,
          onFocus: () => {
            send({ type: "enter", id });
          },
          onChange: (event: { target: { value: string } }) => {
            send({ id, type: "type", text: event.target.value });
          },
          onBlur: () => {
            send({ type: "leave", id });
          },
        } as const,
      };
    },
    canSave:
      value === "editing" && changes.length > 0 && invalidText === undefined,
    submit: () => {
      send({ type: "submit" });
    },
    lostChange: context.lostChange,
    errors: [
      changes.length > 0 && context.error,
      context.lostChange && lostChangeText,
    ],
  };
};
