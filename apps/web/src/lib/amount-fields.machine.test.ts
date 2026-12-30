/// <reference types="node" />
import { setTimeout as wait } from "node:timers/promises";

import { fc, test } from "@fast-check/vitest";
import { describe, expect, it } from "vite-plus/test";
import { createActor, fromPromise } from "xstate";

import {
  amountChanges,
  amountField,
  amountFieldsMachine,
} from "./amount-fields.machine.ts";

type Amounts = Record<string, number | null>;

const settled = async () => {
  await wait(0);
};

const start = (amounts: Amounts) => {
  let server = amounts;
  let fetchedAt = 0;

  const saves: (Record<"succeed" | "fail" | "lose", () => Promise<void>> & {
    sent: Amounts;
  })[] = [];

  const toMap = () => new Map(Object.entries(server));

  const actor = createActor(
    amountFieldsMachine.provide({
      actors: {
        save: fromPromise(async ({ input }) => {
          const sent = Object.fromEntries(
            input.map(({ id, amount }) => [id, amount])
          );

          const answer = Promise.withResolvers<undefined>();

          const fail = async () => {
            answer.reject(new Error("No connection."));
            await settled();
          };

          const succeed = async () => {
            server = { ...server, ...sent };
            answer.resolve(undefined);
            await settled();
          };

          const lose = async () => {
            server = { ...server, ...sent };
            await fail();
          };

          saves.push({ sent, succeed, fail, lose });
          await answer.promise;
        }),
      },
    }),
    { input: { fetchedAt, saved: toMap(), currency: "EUR" } }
  ).start();

  const context = () => actor.getSnapshot().context;

  return {
    saves,
    server: () => server,
    enter: (id: string) => {
      actor.send({ type: "enter", id });
    },
    leave: (id: string) => {
      actor.send({ type: "leave", id });
    },
    type: (id: string, text: string) => {
      actor.send({ type: "type", id, text });
    },
    submit: () => {
      actor.send({ type: "submit" });
    },
    other: (id: string, amount: number | null) => {
      server = { ...server, [id]: amount };
    },
    remove: (id: string) => {
      server = Object.fromEntries(
        Object.entries(server).filter(([key]) => key !== id)
      );
    },
    fetch: () => {
      fetchedAt += 1;
      actor.send({ type: "fetched", saved: toMap(), fetchedAt });
    },
    render: (saved: Amounts) => {
      actor.send({
        type: "fetched",
        saved: new Map(Object.entries(saved)),
        fetchedAt,
      });
    },
    text: (id: string) => amountField(context(), id).text,
    changed: () => amountChanges(context()).map(({ id }) => id),
    error: () => context().error,
    lostChange: () => context().lostChange,
    isSaving: () => actor.getSnapshot().matches("saving"),
  };
};

type Ending = "succeed" | "fail" | "lose";

type Later = "submit" | "fetch" | Ending;

const IDS = ["food", "fun"];
const anyId = () => fc.constantFrom(...IDS);

const step = () =>
  fc.oneof(
    fc.record({ do: fc.constant("enter" as const), id: anyId() }),
    fc.record({ do: fc.constant("leave" as const), id: anyId() }),
    fc.record({
      do: fc.constant("type" as const),
      id: anyId(),
      text: fc.constantFrom("", "3", "30", "30.0", "40", "4.", "1,234"),
    }),
    fc.record({
      do: fc.constant("other" as const),
      id: anyId(),
      amount: fc.constantFrom(null, 300, 3000, 4000),
    }),
    fc.record({
      do: fc.constantFrom(
        "fetch" as const,
        "submit",
        "succeed",
        "fail",
        "lose"
      ),
    })
  );

type Step =
  ReturnType<typeof step> extends fc.Arbitrary<infer Value> ? Value : never;

const someone = (fields: ReturnType<typeof start>) => {
  const typed = new Set<string>();
  let focused: string | null = null;
  let ended = 0;

  const moveTo = (id: string) => {
    if (focused !== null && focused !== id) {
      fields.leave(focused);
    }

    focused = id;
  };

  return {
    typed,
    focused: () => focused,
    does: async (current: Step) => {
      if (current.do === "other") {
        fields.other(current.id, current.amount);
      } else if (current.do === "type") {
        moveTo(current.id);
        fields.type(current.id, current.text);
        typed.add(current.id);
      } else if (current.do === "enter") {
        moveTo(current.id);
        fields.enter(current.id);
      } else if (current.do === "leave") {
        moveTo(current.id);
        fields.leave(current.id);
        focused = null;
      } else if (current.do === "fetch" || current.do === "submit") {
        fields[current.do]();
      } else if (fields.isSaving()) {
        await fields.saves[ended]?.[current.do]();
        ended += 1;
      }
    },
  };
};

describe("amount fields machine", () => {
  test.prop([fc.array(step(), { maxLength: 40 })])(
    "never mixes with typing, never sends more than was typed, and ends with what is saved",
    async (steps) => {
      const fields = start({ food: 3000, fun: null });
      const person = someone(fields);

      const textOf = (id: string | null) =>
        id === null ? null : fields.text(id);

      await Array.fromAsync(steps, async (current) => {
        const saves = fields.saves.length;

        const inside =
          current.do === "enter" || current.do === "type"
            ? current.id
            : person.focused();

        const before = current.do === "type" ? current.text : textOf(inside);
        await person.does(current);
        const stayed = inside === person.focused();

        expect(stayed ? textOf(inside) : before).toBe(before);

        for (const save of fields.saves.slice(saves)) {
          expect(
            Object.keys(save.sent).filter((sent) => !person.typed.has(sent))
          ).toStrictEqual([]);
        }
      });

      await person.does({ do: "succeed" });
      const left = person.focused();

      if (left !== null) {
        fields.leave(left);
      }

      fields.fetch();
      const changed = fields.changed();

      const unchanged = Object.entries(fields.server()).filter(
        ([name]) => !changed.includes(name)
      );

      expect(unchanged.map(([name]) => fields.text(name))).toStrictEqual(
        unchanged.map(([, amount]) =>
          amount === null ? "" : (amount / 100).toFixed(2)
        )
      );
    }
  );

  describe.each<[string, ...Later[]]>([
    ["before a save"],
    ["during a save", "submit"],
    ["after a save", "submit", "succeed"],
    ["after a failed save", "submit", "fail"],
    ["after a failed save and a fetch", "submit", "fail", "fetch"],
    ["after a lost answer", "submit", "lose"],
    ["after a lost answer and a fetch", "submit", "lose", "fetch"],
  ])("%s", (_, ...steps) => {
    const startAndEnter = async (id: string) => {
      const fields = start({ food: 3000, fun: 1000 });
      fields.type("food", "40");
      fields.leave("food");
      fields.enter(id);

      await Array.fromAsync(steps, async (current) => {
        if (current === "submit" || current === "fetch") {
          fields[current]();
        } else {
          await fields.saves[0]?.[current]();
        }
      });

      return fields;
    };

    it.each([
      ["food", "40"],
      ["fun", "10.00"],
    ])(
      "doesn't change the text of %s while someone is in it",
      async (id, text) => {
        const fields = await startAndEnter(id);

        expect(fields.text(id)).toBe(text);

        fields.other(id, 7700);
        fields.fetch();

        expect(fields.text(id)).toBe(text);
      }
    );

    it.each(IDS)(
      "keeps what is typed in %s when it's left and entered again",
      async (id) => {
        const fields = await startAndEnter(id);
        fields.type(id, "4.");
        fields.leave(id);
        fields.enter(id);

        expect(fields.text(id)).toBe("4.");
      }
    );

    it("doesn't change text that is typed but no change", async () => {
      const fields = await startAndEnter("fun");
      fields.type("fun", "10.0");
      fields.other("fun", 7700);
      fields.fetch();

      expect(fields.text("fun")).toBe("10.0");

      fields.leave("fun");

      expect(fields.text("fun")).toBe("77.00");
    });
  });

  it("lets go of a field that is deleted during its save", async () => {
    const fields = start({ food: 3000, fun: null });
    fields.type("food", "40");
    fields.submit();
    fields.type("food", "1,234");
    fields.remove("food");
    fields.fetch();
    await fields.saves[0]?.succeed();

    fields.type("fun", "20");

    expect(fields.changed()).toStrictEqual(["fun"]);

    fields.submit();

    expect(fields.saves[1]?.sent).toStrictEqual({ fun: 2000 });
  });

  it("tells about a change in a deleted field, until the next save", async () => {
    const fields = start({ food: 3000, fun: null });
    fields.type("food", "40");
    fields.remove("food");
    fields.fetch();
    fields.fetch();

    expect(fields.lostChange()).toBeTruthy();

    fields.type("fun", "20");
    fields.submit();

    expect(fields.lostChange()).toBeFalsy();

    await fields.saves[0]?.succeed();
    fields.fetch();

    expect(fields.lostChange()).toBeFalsy();
  });

  it("tells about it too when a save failed because of it", async () => {
    const fields = start({ food: 3000, fun: null });
    fields.type("food", "40");
    fields.submit();
    await fields.saves[0]?.fail();
    fields.remove("food");
    fields.fetch();

    expect(fields.lostChange()).toBeTruthy();
    expect(fields.error()).toBeNull();
  });

  it("says nothing about a deleted field that nobody changed", () => {
    const fields = start({ food: 3000, fun: null });
    fields.type("fun", "20");
    fields.enter("food");
    fields.remove("food");
    fields.fetch();

    expect(fields.lostChange()).toBeFalsy();
  });

  it.each(["before", "after"])(
    "can put the old amount back %s it's clear that only the answer of a save got lost",
    async (when) => {
      const fields = start({ food: 3000, fun: null });
      fields.type("food", "40");
      fields.submit();
      fields.type("fun", "20");
      await fields.saves[0]?.lose();

      if (when === "before") {
        fields.type("food", "30");
        fields.leave("food");
        fields.fetch();
      } else {
        fields.fetch();
        fields.type("food", "30");
      }

      expect(fields.text("food")).toBe("30");
      expect(fields.changed()).toStrictEqual(["food", "fun"]);
      expect(fields.error()).toBeNull();

      fields.submit();

      expect(fields.saves[1]?.sent).toStrictEqual({ food: 3000, fun: 2000 });
    }
  );

  it("can put the old amount back when another save failed after the lost answer", async () => {
    const fields = start({ food: 3000, fun: null });
    fields.type("food", "40");
    fields.submit();
    await fields.saves[0]?.lose();
    fields.type("food", "50");
    fields.submit();
    await fields.saves[1]?.fail();
    fields.fetch();

    expect(fields.error()).toStrictEqual(new Error("No connection."));

    fields.type("food", "30");
    fields.leave("food");

    expect(fields.text("food")).toBe("30");

    fields.submit();

    expect(fields.saves[2]?.sent).toStrictEqual({ food: 3000 });
  });

  it("can put the old amount back when another field was saved after the lost answer", async () => {
    const fields = start({ food: 3000, fun: null });
    fields.type("food", "40");
    fields.submit();
    await fields.saves[0]?.lose();
    fields.type("food", "30");
    fields.type("fun", "20");
    fields.submit();
    await fields.saves[1]?.succeed();

    expect(fields.saves[1]?.sent).toStrictEqual({ fun: 2000 });

    fields.fetch();

    expect(fields.text("food")).toBe("30");
    expect(fields.changed()).toStrictEqual(["food"]);
  });

  it("forgets the error of a save that worked, also when one before it failed", async () => {
    const fields = start({ food: 3000, fun: null });
    fields.type("fun", "20");
    fields.submit();
    await fields.saves[0]?.fail();
    fields.type("fun", "");
    fields.type("food", "40");
    fields.submit();
    await fields.saves[1]?.lose();
    fields.fetch();

    expect(fields.error()).toBeNull();
  });

  it("forgets the error of a save that worked, also when one of its fields is deleted", async () => {
    const fields = start({ food: 3000, fun: null });
    fields.type("food", "40");
    fields.type("fun", "20");
    fields.submit();
    await fields.saves[0]?.lose();
    fields.remove("food");
    fields.fetch();

    expect(fields.error()).toBeNull();
  });

  it("shows what is saved right after the save that follows a failed one", async () => {
    const fields = start({ food: 3000, fun: null });
    fields.type("food", "40");
    fields.leave("food");
    fields.submit();
    await fields.saves[0]?.fail();
    fields.submit();
    await fields.saves[1]?.succeed();

    expect(fields.text("food")).toBe("40.00");
  });

  it("knows after a save that did fail what its fields started from", async () => {
    const fields = start({ food: 3000, fun: null });
    fields.type("food", "40");
    fields.type("fun", "20");
    fields.submit();
    await fields.saves[0]?.fail();
    fields.type("food", "30");
    fields.other("fun", 2000);
    fields.other("food", 5000);
    fields.fetch();
    fields.fetch();

    expect(fields.error()).toStrictEqual(new Error("No connection."));
    expect(fields.changed()).toStrictEqual([]);

    fields.leave("food");

    expect(fields.text("food")).toBe("50.00");

    fields.type("food", "60");
    fields.other("food", 4000);
    fields.fetch();
    fields.type("food", "50");

    expect(fields.changed()).toStrictEqual([]);
  });

  it("saves one at a time, and nothing without a change or with an unclear one", () => {
    const fields = start({ food: 3000, fun: null });
    fields.submit();
    fields.type("food", "30.0");
    fields.submit();
    fields.type("food", "40");
    fields.type("fun", "1,234");
    fields.submit();

    expect(fields.saves).toStrictEqual([]);

    fields.type("fun", "");
    fields.submit();
    fields.submit();

    expect(fields.saves.map(({ sent }) => sent)).toStrictEqual([
      { food: 4000 },
    ]);
  });

  it("counts the amount it started from, or someone else's new one, as no change", () => {
    const fields = start({ food: 3000, fun: null });
    fields.type("food", "300");
    fields.other("food", 5000);
    fields.fetch();
    fields.type("food", "30");

    expect(fields.changed()).toStrictEqual([]);

    fields.leave("food");

    expect(fields.text("food")).toBe("50.00");

    fields.type("food", "77");
    fields.leave("food");
    fields.other("food", 7700);
    fields.fetch();

    expect(fields.text("food")).toBe("77.00");

    fields.other("food", 9000);
    fields.fetch();

    expect(fields.text("food")).toBe("90.00");
  });

  it("knows what a field started from when only another one is saved", async () => {
    const fields = start({ food: 3000, fun: null });
    fields.type("food", "40");
    fields.leave("food");
    fields.submit();
    fields.type("fun", "20");
    fields.type("fun", "");
    fields.leave("fun");
    fields.other("fun", 1000);
    fields.fetch();

    expect(fields.text("fun")).toBe("10.00");

    fields.type("fun", "20");
    await fields.saves[0]?.succeed();
    fields.other("fun", 500);
    fields.fetch();
    fields.type("fun", "10");
    fields.leave("fun");

    expect(fields.text("fun")).toBe("5.00");
  });

  it("keeps a saved amount until the next fetch, even an empty one", async () => {
    const fields = start({ food: 3000, fun: null });
    fields.type("food", "");
    fields.leave("food");
    fields.submit();
    await fields.saves[0]?.succeed();

    expect(fields.text("food")).toBe("");

    fields.render({ food: 3000, fun: null });

    expect(fields.text("food")).toBe("");
    expect(fields.changed()).toStrictEqual([]);

    fields.other("food", 3000);
    fields.fetch();

    expect(fields.text("food")).toBe("30.00");
  });

  it("starts from the saved amount when it's changed again during the save", async () => {
    const fields = start({ food: 3000, fun: 1000 });
    fields.type("food", "40");
    fields.type("fun", "20");
    fields.submit();
    fields.type("food", "30");
    fields.leave("food");
    fields.fetch();

    expect(fields.text("food")).toBe("30");

    await fields.saves[0]?.succeed();

    expect(fields.changed()).toStrictEqual(["food"]);
    expect(fields.text("fun")).toBe("20.00");
  });

  it("keeps the changes of a failed save, and forgets its error with the next one", async () => {
    const fields = start({ food: 3000, fun: null });
    fields.type("food", "40");
    fields.leave("food");
    fields.submit();
    await fields.saves[0]?.fail();

    expect(fields.error()).toStrictEqual(new Error("No connection."));
    expect(fields.text("food")).toBe("40");

    fields.submit();

    expect(fields.error()).toBeNull();
    expect(fields.saves[1]?.sent).toStrictEqual({ food: 4000 });
  });
});
