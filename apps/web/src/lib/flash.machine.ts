import { setup } from "xstate";

interface Types {
  events?: { type: "flash" };
}

const types: Types = {};

/** On for a moment, e.g. to say "Saved" on a button. Another flash starts the moment again. */
export const flashMachine = setup({ types }).createMachine({
  on: { flash: ".on" },
  initial: "off",
  states: {
    off: {},
    on: { after: { 1500: "off" } },
  },
});
