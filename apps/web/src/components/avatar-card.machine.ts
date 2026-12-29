import { assign, fromPromise, setup } from "xstate";

import type { CategoryColor, CategoryIcon } from "#/lib/appearance.ts";
import { notProvided } from "#/lib/errors.ts";

export interface AvatarValues {
  name: string;
  color: CategoryColor;
  icon: CategoryIcon;
}

interface Context {
  values: AvatarValues;
  surelySaved: Partial<AvatarValues>;
  sent: AvatarValues;
  nameMissing: boolean;
  error: unknown;
}

type Event =
  | { type: "change"; values: Partial<AvatarValues> }
  | { type: "submit" };

const changesOf = (
  values: AvatarValues,
  surelySaved: Context["surelySaved"]
) => {
  const name = values.name.trim();

  return {
    ...(name !== surelySaved.name && { name }),
    ...(values.color !== surelySaved.color && { color: values.color }),
    ...(values.icon !== surelySaved.icon && { icon: values.icon }),
  };
};

interface Types {
  input?: AvatarValues;
  context?: Context;
  events?: Event;
}

const types: Types = {};

/** Saves what was changed of a name, color and icon, while others may change the rest. */
export const avatarCardMachine = setup({
  types,
  actors: {
    /** Gets the changes, and returns everything that is saved. */
    save: fromPromise<AvatarValues, Partial<AvatarValues>>(notProvided),
  },
  guards: {
    hasChanges: ({ context: { values, surelySaved } }) =>
      Object.keys(changesOf(values, surelySaved)).length > 0,
  },
}).createMachine({
  context: ({ input }) => ({
    values: input,
    surelySaved: input,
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
          { target: "saving" },
        ],
      },
      states: {
        idle: {},
        /** Something may be changed again, already during the save. */
        saved: {
          always: { guard: "hasChanges", target: "idle" },
          after: { 1500: "idle" },
        },
      },
    },
    saving: {
      entry: assign({ sent: ({ context }) => context.values, error: null }),
      invoke: {
        src: "save",
        input: ({ context }) => changesOf(context.sent, context.surelySaved),
        onDone: {
          target: "ready.saved",
          actions: assign(
            ({ context: { values, sent }, event: { output } }) => ({
              surelySaved: output,
              values: {
                name: values.name === sent.name ? output.name : values.name,
                color:
                  values.color === sent.color ? output.color : values.color,
                icon: values.icon === sent.icon ? output.icon : values.icon,
              },
            })
          ),
        },
        onError: {
          target: "ready",
          actions: assign(({ context: { sent, surelySaved }, event }) => {
            const changes = changesOf(sent, surelySaved);

            return {
              surelySaved: {
                name: changes.name === undefined ? surelySaved.name : undefined,
                color:
                  changes.color === undefined ? surelySaved.color : undefined,
                icon: changes.icon === undefined ? surelySaved.icon : undefined,
              },
              error: event.error,
            };
          }),
        },
      },
    },
  },
});
