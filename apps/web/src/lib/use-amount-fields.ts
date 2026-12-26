import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { cleanAmountInput, parseAmount, toAmountInput } from "./money.ts";
import { refreshFamilyData } from "./queries.ts";

type Amount = number | null;
/** The text of a field that someone is in or has changed. */
type Edit = {
  text: string;
  /** The saved amount this started from. Typing it again is no change. */
  from: Amount;
};

/**
 * Amount fields that save together, while other people may change the same amounts. Only what this
 * person changed is saved. Every other field shows the newest saved amount, except the one they
 * are in: its text never changes by itself, as that would mix with what they type.
 */
export function useAmountFields({
  saved,
  fetchedAt,
  currency,
  save,
}: {
  /** The saved amount of every field, by id. Null = an empty field. */
  saved: ReadonlyMap<string, Amount>;
  /** When `saved` was fetched. A fetch can bring the same amounts again. */
  fetchedAt: number;
  currency: string;
  save: (changes: Array<{ id: string; amount: Amount }>) => Promise<void>;
}) {
  const queryClient = useQueryClient();
  const [edits, setEdits] = useState<ReadonlyMap<string, Edit>>(new Map());
  const [focused, setFocused] = useState<string | null>(null);
  // What was saved here. It's newer than `saved` until the next fetch, which may fail or wait.
  const [sent, setSent] = useState({ amounts: new Map<string, Amount>(), fetchedAt });
  const sentAmounts = sent.fetchedAt === fetchedAt ? sent.amounts : new Map<string, Amount>();

  const mutation = useMutation({
    mutationFn: save,
    onSuccess: (_, changes) => {
      const amounts = new Map(sentAmounts);
      for (const { id, amount } of changes) {
        amounts.set(id, amount);
      }
      setSent({ amounts, fetchedAt });
      setEdits((current) => {
        const next = new Map(current);
        for (const { id, amount } of changes) {
          const edit = current.get(id);
          if (edit) {
            next.set(id, { ...edit, from: amount });
          }
        }
        return next;
      });
      return refreshFamilyData(queryClient);
    },
    // It may have been saved, with only the answer lost.
    onError: () => {
      void refreshFamilyData(queryClient);
    },
  });

  const newest = (id: string): Amount =>
    (sentAmounts.has(id) ? sentAmounts.get(id) : saved.get(id)) ?? null;
  const read = (text: string) => parseAmount(text, currency);
  const isInvalid = (text: string) => text !== "" && read(text) === null;
  const isChange = (id: string, { text, from }: Edit) =>
    isInvalid(text) || (read(text) !== from && read(text) !== newest(id));

  // Until a save is done it's unclear what its fields started from, so they wait for it.
  const saving = new Set(mutation.isPending ? mutation.variables.map(({ id }) => id) : []);
  const kept = [...edits].filter(
    ([id, edit]) => id === focused || saving.has(id) || isChange(id, edit),
  );
  if (kept.length < edits.size) {
    setEdits(new Map(kept));
  }

  const changes = [...saved.keys()].flatMap((id) => {
    const edit = edits.get(id);
    return edit && isChange(id, edit) ? [{ id, text: edit.text }] : [];
  });
  const invalidText = changes.find(({ text }) => isInvalid(text))?.text;
  const canSave = changes.length > 0 && invalidText === undefined && !mutation.isPending;

  return {
    field: (id: string) => {
      const amount = newest(id);
      const edit = edits.get(id) ?? {
        text: amount === null ? "" : toAmountInput(amount, currency),
        from: amount,
      };
      const enter = (text: string) => {
        setFocused(id);
        setEdits((current) => new Map(current).set(id, { ...edit, text }));
      };
      return {
        amount: read(edit.text),
        input: {
          inputMode: "decimal",
          autoComplete: "off",
          value: edit.text,
          "aria-invalid": isInvalid(edit.text),
          onFocus: () => enter(edit.text),
          onChange: (event: { target: { value: string } }) =>
            enter(cleanAmountInput(event.target.value)),
          onBlur: () => setFocused(null),
        } as const,
      };
    },
    /** The first text that can't be read as an amount. */
    invalidText,
    canSave,
    submit: () => {
      if (canSave) {
        mutation.mutate(changes.map(({ id, text }) => ({ id, amount: read(text) })));
      }
    },
    /** Why the last save failed, while there is still something to save. */
    error: changes.length > 0 ? mutation.error : null,
  };
}
