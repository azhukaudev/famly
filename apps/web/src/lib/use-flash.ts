import { useState } from "react";

/** Turns `on` for a moment, e.g. to say "Saved" on a button. */
export function useFlash() {
  const [on, setOn] = useState(false);
  return {
    on,
    flash: () => {
      setOn(true);
      setTimeout(() => setOn(false), 1500);
    },
  };
}
