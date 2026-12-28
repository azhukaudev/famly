import { assign, fromPromise, setup } from "xstate";

import type { CategoryColor, CategoryIcon } from "#/lib/appearance.ts";

export type AvatarValues = { name: string; color: CategoryColor; icon: CategoryIcon };

type Context = {
  /** What the fields show. */
  values: AvatarValues;
  /** What is saved. After a save that failed its part is unknown: only the answer may be lost. */
  known: Partial<AvatarValues>;
  /** The fields at the start of the last save. */
  sent: AvatarValues;
  nameMissing: boolean;
  error: unknown;
};
type Event = { type: "change"; values: Partial<AvatarValues> } | { type: "submit" };

/** What differs from what is saved, so what was changed here. */
function changesOf(values: AvatarValues, known: Context["known"]): Partial<AvatarValues> {
  const name = values.name.trim();
  return {
    ...(name !== known.name && { name }),
    ...(values.color !== known.color && { color: values.color }),
    ...(values.icon !== known.icon && { icon: values.icon }),
  };
}

const types: { input?: AvatarValues; context?: Context; events?: Event } = {};

/** Saves what was changed of a name, color and icon, while others may change the rest. */
export const avatarCardMachine = setup({
  types,
  actors: {
    /** Gets the changes, and returns everything that is saved. */
    save: fromPromise<AvatarValues, Partial<AvatarValues>>(() =>
      Promise.reject(new Error("Not provided")),
    ),
  },
  guards: {
    hasChanges: ({ context: { values, known } }) =>
      Object.keys(changesOf(values, known)).length > 0,
  },
}).createMachine({
  context: ({ input }) => ({
    values: input,
    known: input,
    sent: input,
    nameMissing: false,
    error: null,
  }),
  on: {
    change: {
      actions: assign(({ context, event }) => ({
        values: { ...context.values, ...event.values },
        nameMissing: context.nameMissing && event.values.name === undefined,
      })),
    },
  },
  initial: "ready",
  states: {
    ready: {
      initial: "idle",
      on: {
        submit: [
          {
            guard: ({ context }) => context.values.name.trim() === "",
            actions: assign({ nameMissing: true }),
          },
          // Also without changes: someone else may have made some, and "Saved" has to be true.
          { target: "saving" },
        ],
      },
      states: {
        idle: {},
        // Something may be changed again, already during the save.
        saved: { always: { guard: "hasChanges", target: "idle" }, after: { 1500: "idle" } },
      },
    },
    saving: {
      entry: assign({ sent: ({ context }) => context.values, error: null }),
      invoke: {
        src: "save",
        input: ({ context }) => changesOf(context.sent, context.known),
        onDone: {
          target: "ready.saved",
          actions: assign(({ context: { values, sent }, event: { output } }) => ({
            known: output,
            // Not over something that was changed again during the save.
            values: {
              name: values.name === sent.name ? output.name : values.name,
              color: values.color === sent.color ? output.color : values.color,
              icon: values.icon === sent.icon ? output.icon : values.icon,
            },
          })),
        },
        onError: {
          target: "ready",
          actions: assign(({ context: { sent, known }, event }) => {
            const changes = changesOf(sent, known);
            return {
              known: {
                name: changes.name === undefined ? known.name : undefined,
                color: changes.color === undefined ? known.color : undefined,
                icon: changes.icon === undefined ? known.icon : undefined,
              },
              error: event.error,
            };
          }),
        },
      },
    },
  },
});
