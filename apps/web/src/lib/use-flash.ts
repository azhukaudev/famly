import { useMachine } from "@xstate/react";

import { flashMachine } from "./flash.machine.ts";

/** Turns `on` for a moment, e.g. to say "Saved" on a button. */
export const useFlash = () => {
  const [state, send] = useMachine(flashMachine);

  return {
    on: state.matches("on"),
    flash: () => {
      send({ type: "flash" });
    },
  };
};
