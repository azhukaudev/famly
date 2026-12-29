import { describe, expect, it } from "vite-plus/test";
import { SimulatedClock, createActor } from "xstate";

import { flashMachine } from "./flash.machine.ts";

describe("flash machine", () => {
  it("is on for a moment, which starts again with another flash", () => {
    const clock = new SimulatedClock();
    const actor = createActor(flashMachine, { clock }).start();
    const isOn = () => actor.getSnapshot().matches("on");

    expect(isOn()).toBeFalsy();

    actor.send({ type: "flash" });
    clock.increment(1000);
    actor.send({ type: "flash" });
    clock.increment(1499);

    expect(isOn()).toBeTruthy();

    clock.increment(1);

    expect(isOn()).toBeFalsy();
  });
});
