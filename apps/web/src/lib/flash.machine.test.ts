import { expect, it } from "vite-plus/test";
import { SimulatedClock, createActor } from "xstate";

import { flashMachine } from "./flash.machine.ts";

it("is on for a moment, which starts again with another flash", () => {
  const clock = new SimulatedClock();
  const actor = createActor(flashMachine, { clock }).start();
  const isOn = () => actor.getSnapshot().matches("on");
  expect(isOn()).toBe(false);

  actor.send({ type: "flash" });
  clock.increment(1000);
  actor.send({ type: "flash" });
  clock.increment(1499);
  expect(isOn()).toBe(true);
  clock.increment(1);
  expect(isOn()).toBe(false);
});
