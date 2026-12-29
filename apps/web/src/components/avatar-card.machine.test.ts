import { describe, expect, it, vi } from "vite-plus/test";
import { SimulatedClock, createActor, fromPromise, waitFor } from "xstate";

import { avatarCardMachine } from "./avatar-card.machine.ts";
import type { AvatarValues } from "./avatar-card.machine.ts";

const saved: AvatarValues = { name: "Foxes", color: "#64748b", icon: "house" };

type Save = (changes: Partial<AvatarValues>) => AvatarValues;

const savesAll: Save = (changes) => ({ ...saved, ...changes });

const failsOnce = () => {
  let isDown = true;

  const save: Save = (changes) => {
    if (isDown) {
      isDown = false;
      throw new Error("No connection.");
    }

    return savesAll(changes);
  };

  return save;
};

const start = (save: Save) => {
  const clock = new SimulatedClock();

  const sent = vi.fn<(changes: Partial<AvatarValues>) => void>();

  const actor = createActor(
    avatarCardMachine.provide({
      actors: {
        save: fromPromise(async ({ input }) => {
          sent(input);

          return await Promise.resolve(save(input));
        }),
      },
    }),
    { input: saved, clock }
  ).start();

  return {
    actor,
    clock,
    sent,
    saveEnds: async () => {
      await waitFor(actor, (snapshot) => !snapshot.matches("saving"));
    },
    change: (values: Partial<AvatarValues>) => {
      actor.send({ type: "change", values });
    },
    submit: () => {
      actor.send({ type: "submit" });
    },
    context: () => actor.getSnapshot().context,
    state: () => actor.getSnapshot().value,
  };
};

describe("avatar card machine", () => {
  it("sends only what differs from what is saved, and says Saved for a moment", async () => {
    const card = start(savesAll);
    card.change({ name: " Owls ", icon: "star" });
    card.submit();
    card.submit();
    await card.saveEnds();

    expect(card.sent.mock.calls).toStrictEqual([
      [{ name: "Owls", icon: "star" }],
    ]);
    expect(card.context().values).toStrictEqual({
      ...saved,
      name: "Owls",
      icon: "star",
    });

    expect(card.state()).toStrictEqual({ ready: "saved" });

    card.clock.increment(1499);

    expect(card.state()).toStrictEqual({ ready: "saved" });

    card.clock.increment(1);

    expect(card.state()).toStrictEqual({ ready: "idle" });
  });

  it("sends only what changed since the last save", async () => {
    const card = start(savesAll);
    card.change({ name: "Owls" });
    card.submit();
    await card.saveEnds();
    card.change({ color: "#22c55e" });
    card.submit();

    expect(card.sent).toHaveBeenLastCalledWith({ color: "#22c55e" });
  });

  it("shows what someone else saved, but not over what is changed during the save", async () => {
    const other: AvatarValues = {
      name: "Hawks",
      color: "#22c55e",
      icon: "star",
    };

    const card = start(() => other);
    card.submit();
    card.change({ name: "Owls" });
    await card.saveEnds();

    expect(card.context().values).toStrictEqual({ ...other, name: "Owls" });

    card.submit();
    card.change({ color: "#ec4899", icon: "cat" });
    await card.saveEnds();

    expect(card.context().values).toStrictEqual({
      name: "Hawks",
      color: "#ec4899",
      icon: "cat",
    });
    expect(card.sent.mock.calls).toStrictEqual([[{}], [{ name: "Owls" }]]);
  });

  it.each([
    [{ name: "Owls" }, { name: "Foxes" }],
    [{ color: "#22c55e" }, { color: "#64748b" }],
    [{ icon: "star" }, { icon: "house" }],
  ] satisfies [Partial<AvatarValues>, Partial<AvatarValues>][])(
    "sends %o again after a failed save, even when it's taken back",
    async (changed, back) => {
      const card = start(failsOnce());
      card.change(changed);
      card.submit();
      await card.saveEnds();

      expect(card.state()).toStrictEqual({ ready: "idle" });
      expect(card.context().error).toStrictEqual(new Error("No connection."));

      card.change(back);
      card.submit();

      expect(card.context().error).toBeNull();
      expect(card.sent).toHaveBeenLastCalledWith(back);
    }
  );

  it("says Saved only while everything it shows is saved", async () => {
    const card = start(savesAll);
    card.change({ name: "Owls" });
    card.submit();
    card.change({ name: "Hawks" });
    await card.saveEnds();

    expect(card.state()).toStrictEqual({ ready: "idle" });

    card.submit();
    await card.saveEnds();
    card.change({ name: "Hawks " });

    expect(card.state()).toStrictEqual({ ready: "saved" });

    card.change({ color: "#22c55e" });

    expect(card.state()).toStrictEqual({ ready: "idle" });
  });

  it("keeps the error of a failed save until the next save", async () => {
    const card = start(failsOnce());
    card.change({ color: "#22c55e" });
    card.submit();
    await card.saveEnds();
    card.change({ name: "" });
    card.submit();
    card.change({ name: "Owls" });

    expect(card.context().error).toStrictEqual(new Error("No connection."));
  });

  it("doesn't ask for a name before the first save", () => {
    const card = start(() => saved);
    card.change({ name: "" });

    expect(card.context().nameMissing).toBeFalsy();
  });

  it("asks for a name until one is typed, and sends nothing without it", async () => {
    const card = start(() => saved);
    card.submit();
    await card.saveEnds();
    card.sent.mockClear();
    card.change({ name: " " });
    card.submit();

    expect(card.context().nameMissing).toBeTruthy();
    expect(card.state()).toStrictEqual({ ready: "idle" });

    card.change({ icon: "star" });

    expect(card.context().nameMissing).toBeTruthy();

    card.change({ name: "O" });

    expect(card.context().nameMissing).toBeFalsy();
    expect(card.sent).not.toHaveBeenCalled();
  });
});
