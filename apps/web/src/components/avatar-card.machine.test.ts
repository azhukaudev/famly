import { describe, expect, it, vi } from "vite-plus/test";
import { SimulatedClock, createActor, fromPromise } from "xstate";

import { avatarCardMachine } from "./avatar-card.machine.ts";
import type { AvatarValues } from "./avatar-card.machine.ts";

const saved: AvatarValues = { name: "Foxes", color: "#64748b", icon: "house" };
const settled = () =>
  new Promise<void>((done) => {
    setTimeout(done);
  });

function start(save: (changes: Partial<AvatarValues>) => Promise<AvatarValues>) {
  const clock = new SimulatedClock();
  const spy = vi.fn<typeof save>(save);
  const actor = createActor(
    avatarCardMachine.provide({ actors: { save: fromPromise(({ input }) => spy(input)) } }),
    { input: saved, clock },
  ).start();
  return {
    actor,
    clock,
    save: spy,
    change: (values: Partial<AvatarValues>) => actor.send({ type: "change", values }),
    submit: () => actor.send({ type: "submit" }),
    context: () => actor.getSnapshot().context,
    state: () => actor.getSnapshot().value,
  };
}

describe("avatarCardMachine", () => {
  it("sends only what differs from what is saved, and says Saved for a moment", async () => {
    const card = start(async (changes) => ({ ...saved, ...changes }));
    card.change({ name: " Owls ", icon: "star" });
    card.submit();
    // A second click during the save sends nothing.
    card.submit();
    await settled();
    expect(card.save.mock.calls).toEqual([[{ name: "Owls", icon: "star" }]]);
    expect(card.context().values).toEqual({ ...saved, name: "Owls", icon: "star" });

    expect(card.state()).toEqual({ ready: "saved" });
    card.clock.increment(1499);
    expect(card.state()).toEqual({ ready: "saved" });
    card.clock.increment(1);
    expect(card.state()).toEqual({ ready: "idle" });

    card.change({ color: "#22c55e" });
    card.submit();
    expect(card.save).toHaveBeenLastCalledWith({ color: "#22c55e" });
  });

  it("shows what someone else saved, but not over what is changed during the save", async () => {
    const other: AvatarValues = { name: "Hawks", color: "#22c55e", icon: "star" };
    const card = start(async () => other);
    card.submit();
    card.change({ name: "Owls" });
    await settled();
    expect(card.context().values).toEqual({ ...other, name: "Owls" });

    card.submit();
    card.change({ color: "#ec4899", icon: "cat" });
    await settled();
    expect(card.context().values).toEqual({ name: "Hawks", color: "#ec4899", icon: "cat" });
    expect(card.save.mock.calls).toEqual([[{}], [{ name: "Owls" }]]);
  });

  it.each([
    [{ name: "Owls" }, { name: "Foxes" }],
    [{ color: "#22c55e" }, { color: "#64748b" }],
    [{ icon: "star" }, { icon: "house" }],
  ] satisfies Array<[Partial<AvatarValues>, Partial<AvatarValues>]>)(
    "sends %o again after a failed save, even when it's taken back",
    async (changed, back) => {
      const card = start(async (changes) => ({ ...saved, ...changes }));
      card.save.mockRejectedValueOnce(new Error("No connection."));
      card.change(changed);
      card.submit();
      await settled();
      expect(card.state()).toEqual({ ready: "idle" });
      expect(card.context().error).toEqual(new Error("No connection."));

      card.change(back);
      card.submit();
      expect(card.context().error).toBeNull();
      expect(card.save).toHaveBeenLastCalledWith(back);
    },
  );

  it("says Saved only while everything it shows is saved", async () => {
    const card = start(async (changes) => ({ ...saved, ...changes }));
    card.change({ name: "Owls" });
    card.submit();
    card.change({ name: "Hawks" });
    await settled();
    expect(card.state()).toEqual({ ready: "idle" });

    card.submit();
    await settled();
    card.change({ name: "Hawks " });
    expect(card.state()).toEqual({ ready: "saved" });
    card.change({ color: "#22c55e" });
    expect(card.state()).toEqual({ ready: "idle" });
  });

  it("keeps the error of a failed save until the next save", async () => {
    const card = start(async () => saved);
    card.save.mockRejectedValueOnce(new Error("No connection."));
    card.change({ color: "#22c55e" });
    card.submit();
    await settled();
    card.change({ name: "" });
    card.submit();
    card.change({ name: "Owls" });
    expect(card.context().error).toEqual(new Error("No connection."));
  });

  it("asks for a name until one is typed, and sends nothing without it", async () => {
    const card = start(async () => saved);
    expect(card.context().nameMissing).toBe(false);
    card.submit();
    await settled();
    card.save.mockClear();
    card.change({ name: " " });
    card.submit();
    expect(card.context().nameMissing).toBe(true);
    // Right after another save, so this one doesn't look saved too.
    expect(card.state()).toEqual({ ready: "idle" });
    card.change({ icon: "star" });
    expect(card.context().nameMissing).toBe(true);
    card.change({ name: "O" });
    expect(card.context().nameMissing).toBe(false);
    expect(card.save).not.toHaveBeenCalled();
  });
});
