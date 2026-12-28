import { assign, fromPromise, setup } from "xstate";

import { cleanAmountInput, parseAmount, toAmountInput } from "./money.ts";

type Amount = number | null;
type Amounts = ReadonlyMap<string, Amount>;
type Change = { id: string; amount: Amount };
/** The text of a field that someone is in or has changed. */
type Edit = {
  text: string;
  /** The saved amount this started from. Typing it again is no change. */
  from: Amount;
};

type Input = {
  /** The saved amount of every field, by id. Null = an empty field. */
  saved: Amounts;
  /** When `saved` was fetched. A fetch can bring the same amounts again. */
  fetchedAt: number;
  currency: string;
};
type Context = Input & {
  edits: ReadonlyMap<string, Edit>;
  /** The field someone is in. */
  focused: string | null;
  /** What is on its way to the server. */
  sent: Array<Change>;
  /** What failed saves sent since the last fetch. It may be saved, with only the answer lost. */
  unsure: Array<Change>;
  /** Why the last save failed, and what it sent. */
  error: unknown;
  failed: Array<Change>;
};
type Event =
  | { type: "enter" | "leave"; id: string }
  | { type: "type"; id: string; text: string }
  | ({ type: "fetched" } & Pick<Input, "saved" | "fetchedAt">)
  | { type: "submit" };

const isInvalid = (context: Context, { text }: Edit) =>
  text !== "" && parseAmount(text, context.currency) === null;

function editOf({ saved, currency, edits }: Context, id: string): Edit {
  const from = saved.get(id) ?? null;
  return edits.get(id) ?? { text: from === null ? "" : toAmountInput(from, currency), from };
}

function isChange(context: Context, id: string) {
  const edit = editOf(context, id);
  const amount = parseAmount(edit.text, context.currency);
  return (
    isInvalid(context, edit) || (amount !== edit.from && amount !== (context.saved.get(id) ?? null))
  );
}

/** What a field shows. */
export function amountField(context: Context, id: string) {
  const edit = editOf(context, id);
  return {
    text: edit.text,
    amount: parseAmount(edit.text, context.currency),
    invalid: isInvalid(context, edit),
  };
}

/** The fields this person has changed. */
export function amountChanges(context: Context) {
  return [...context.saved.keys()].flatMap((id) =>
    isChange(context, id) ? [{ id, ...amountField(context, id) }] : [],
  );
}

const has = (changes: Array<Change>, id: string) => changes.some((change) => change.id === id);

/** Changes the items that were sent, and adds none. */
const withSent = <Item>(
  items: ReadonlyMap<string, Item>,
  sent: Array<Change>,
  change: (item: Item, amount: Amount) => Item,
) =>
  new Map(
    [...items].map(([id, item]) => {
      const match = sent.find((one) => one.id === id);
      return [id, match ? change(item, match.amount) : item];
    }),
  );

/** Takes in fresh amounts, which also show if a save that failed did save. */
function takeFetched(
  { edits, unsure, error, failed }: Context,
  { saved, fetchedAt }: Pick<Input, "saved" | "fetchedAt">,
) {
  const isSaved = ({ id, amount }: Change) => saved.get(id) === amount;
  return {
    saved,
    fetchedAt,
    edits: withSent(edits, unsure.filter(isSaved), ({ text }, amount) => ({ text, from: amount })),
    unsure: [],
    // A field that is deleted says nothing about the save.
    error: failed.every((change) => !saved.has(change.id) || isSaved(change)) ? null : error,
  };
}

const types: { input?: Input; context?: Context; events?: Event } = {};

/**
 * Amount fields that save together, while other people may change the same amounts. Only what this
 * person changed is saved. Every other field shows the newest saved amount, except the one they
 * are in: its text never changes by itself, as that would mix with what they type.
 */
export const amountFieldsMachine = setup({
  types,
  actors: {
    save: fromPromise<void, Array<Change>>(() => Promise.reject(new Error("Not provided"))),
  },
  guards: {
    canSave: ({ context }) => {
      const changes = amountChanges(context);
      return changes.length > 0 && !changes.some(({ invalid }) => invalid);
    },
  },
  actions: {
    // Until it's clear if a save worked, its fields wait: what they started from may change.
    forgetUnchanged: assign({
      edits: ({ context }) =>
        new Map(
          [...context.edits].filter(
            ([id]) =>
              id === context.focused ||
              has(context.sent, id) ||
              has(context.unsure, id) ||
              isChange(context, id),
          ),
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
      actions: [assign(({ context, event }) => takeFetched(context, event)), "forgetUnchanged"],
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
        sent: ({ context }) => amountChanges(context).map(({ id, amount }) => ({ id, amount })),
        error: null,
      }),
      invoke: {
        src: "save",
        input: ({ context }) => context.sent,
        onDone: {
          target: "editing",
          actions: assign(({ context: { saved, edits, sent, unsure } }) => ({
            // Newer than what was fetched, until the next fetch. That one may fail or wait. A field
            // that a fetch took away during the save stays away.
            saved: withSent(saved, sent, (_, amount) => amount),
            edits: withSent(edits, sent, ({ text }, amount) => ({ text, from: amount })),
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
