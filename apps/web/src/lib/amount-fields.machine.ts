import { assign, fromPromise, setup } from "xstate";

import { notProvided } from "./errors.ts";
import { cleanAmountInput, parseAmount, toAmountInput } from "./money.ts";

type Amount = number | null;

type Amounts = ReadonlyMap<string, Amount>;

interface Change {
  id: string;
  amount: Amount;
}

/** The text of a field that someone is in or has changed. */
interface Edit {
  text: string;
  /** The saved amount this started from. Typing it again is no change. */
  from: Amount;
}

interface Input {
  /** The saved amount of every field, by id. Null = an empty field. */
  saved: Amounts;
  /** When `saved` was fetched. A fetch can bring the same amounts again. */
  fetchedAt: number;
  currency: string;
}

type Context = Input & {
  edits: ReadonlyMap<string, Edit>;
  /** The field someone is in. */
  focused: string | null;
  /** What is on its way to the server. */
  sent: Change[];
  /** What failed saves sent since the last fetch. It may be saved, with only the answer lost. */
  unsure: Change[];
  /** Why the last save failed, and what it sent. */
  error: unknown;
  failed: Change[];
  /** True once a field that this person had changed is deleted, until the next save. */
  lostChange: boolean;
};

type Event =
  | { type: "enter" | "leave"; id: string }
  | { type: "type"; id: string; text: string }
  | ({ type: "fetched" } & Pick<Input, "saved" | "fetchedAt">)
  | { type: "submit" };

const isInvalid = (context: Context, { text }: Edit) =>
  text !== "" && parseAmount(text, context.currency) === null;

const editOf = ({ saved, currency, edits }: Context, id: string) => {
  const from = saved.get(id) ?? null;

  return (
    edits.get(id) ?? {
      text: from === null ? "" : toAmountInput(from, currency),
      from,
    }
  );
};

const isChange = (context: Context, id: string) => {
  const edit = editOf(context, id);
  const amount = parseAmount(edit.text, context.currency);

  return (
    isInvalid(context, edit) ||
    (amount !== edit.from && amount !== (context.saved.get(id) ?? null))
  );
};

/** What a field shows. */
export const amountField = (context: Context, id: string) => {
  const edit = editOf(context, id);

  return {
    text: edit.text,
    amount: parseAmount(edit.text, context.currency),
    invalid: isInvalid(context, edit),
  };
};

/** The fields this person has changed. */
export const amountChanges = (context: Context) =>
  [...context.saved.keys()].flatMap((id) =>
    isChange(context, id) ? [{ id, ...amountField(context, id) }] : []
  );

const has = (changes: Change[], id: string) =>
  changes.some((change) => change.id === id);

const withSent = <Item>(
  items: ReadonlyMap<string, Item>,
  sent: Change[],
  change: (item: Item, amount: Amount) => Item
) =>
  new Map(
    [...items].map(([id, item]) => {
      const match = sent.find((one) => one.id === id);

      return [id, match ? change(item, match.amount) : item];
    })
  );

const takeFetched = (
  context: Context,
  { saved, fetchedAt }: Pick<Input, "saved" | "fetchedAt">
) => {
  const { edits, unsure, error, failed, lostChange } = context;
  const isSaved = ({ id, amount }: Change) => saved.get(id) === amount;

  return {
    saved,
    fetchedAt,
    edits: withSent(edits, unsure.filter(isSaved), ({ text }, amount) => ({
      text,
      from: amount,
    })),
    unsure: [],
    error: failed.every((change) => !saved.has(change.id) || isSaved(change))
      ? null
      : error,
    lostChange:
      lostChange || amountChanges(context).some(({ id }) => !saved.has(id)),
  };
};

interface Types {
  input?: Input;
  context?: Context;
  events?: Event;
}

const types: Types = {};

/**
 * Amount fields that save together, while other people may change the same amounts. Only what this
 * person changed is saved. Every other field shows the newest saved amount, except the one they
 * are in: its text never changes by itself, as that would mix with what they type.
 */
export const amountFieldsMachine = setup({
  types,
  actors: {
    save: fromPromise<unknown, Change[]>(notProvided),
  },
  guards: {
    canSave: ({ context }) => {
      const changes = amountChanges(context);

      return changes.length > 0 && !changes.some(({ invalid }) => invalid);
    },
  },
  actions: {
    /** Until it's clear if a save worked, its fields wait: what they started from may change. */
    forgetUnchanged: assign({
      edits: ({ context }) =>
        new Map(
          [...context.edits].filter(
            ([id]) =>
              id === context.focused ||
              has(context.sent, id) ||
              has(context.unsure, id) ||
              isChange(context, id)
          )
        ),
    }),
  },
}).createMachine({
  context: ({ input }) => ({
    ...input,
    edits: new Map(),
    focused: null,
    sent: [],
    unsure: [],
    error: null,
    failed: [],
    lostChange: false,
  }),
  on: {
    enter: {
      actions: assign(({ context, event: { id } }) => ({
        focused: id,
        edits: new Map(context.edits).set(id, editOf(context, id)),
      })),
    },
    type: {
      actions: assign(({ context, event: { id, text } }) => ({
        focused: id,
        edits: new Map(context.edits).set(id, {
          ...editOf(context, id),
          text: cleanAmountInput(text),
        }),
      })),
    },
    leave: { actions: [assign({ focused: null }), "forgetUnchanged"] },
    fetched: {
      guard: ({ context, event }) => event.fetchedAt !== context.fetchedAt,
      actions: [
        assign(({ context, event }) => takeFetched(context, event)),
        "forgetUnchanged",
      ],
    },
  },
  initial: "editing",
  states: {
    editing: {
      entry: [assign({ sent: [] }), "forgetUnchanged"],
      on: { submit: { guard: "canSave", target: "saving" } },
    },
    saving: {
      entry: assign({
        sent: ({ context }) =>
          amountChanges(context).map(({ id, amount }) => ({ id, amount })),
        error: null,
        lostChange: false,
      }),
      invoke: {
        src: "save",
        input: ({ context }) => context.sent,
        onDone: {
          target: "editing",
          actions: assign(({ context: { saved, edits, sent, unsure } }) => ({
            saved: withSent(saved, sent, (_, amount) => amount),
            edits: withSent(edits, sent, ({ text }, amount) => ({
              text,
              from: amount,
            })),
            unsure: unsure.filter(({ id }) => !has(sent, id)),
          })),
        },
        onError: {
          target: "editing",
          actions: assign(({ context: { sent, unsure }, event }) => ({
            unsure: [...unsure, ...sent],
            error: event.error,
            failed: sent,
          })),
        },
      },
    },
  },
});
