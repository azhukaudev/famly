import { fc, test } from "@fast-check/vitest";
import { describe, expect, it } from "vite-plus/test";
import { createActor, fromPromise } from "xstate";

import { amountChanges, amountField, amountFieldsMachine } from "./amount-fields.machine.ts";

type Amounts = Record<string, number | null>;

const settled = () =>
  new Promise<void>((done) => {
    setTimeout(done);
  });

/** The fields, and a server whose saves end when they're told to. */
function start(amounts: Amounts) {
  let server = amounts;
  let fetchedAt = 0;
  const saves: Array<Record<"succeed" | "fail" | "lose", () => Promise<void>> & { sent: Amounts }> =
    [];
  const toMap = () => new Map(Object.entries(server));
  const actor = createActor(
    amountFieldsMachine.provide({
      actors: {
        save: fromPromise(({ input }) => {
          const sent = Object.fromEntries(input.map(({ id, amount }) => [id, amount]));
          return new Promise<void>((resolve, reject) => {
            const fail = () => {
              reject(new Error("No connection."));
              return settled();
            };
            saves.push({
              sent,
              succeed: () => {
                server = { ...server, ...sent };
                resolve();
                return settled();
              },
              fail,
              /** It's saved, but the answer gets lost. */
              lose: () => {
                server = { ...server, ...sent };
                return fail();
              },
            });
          });
        }),
      },
    }),
    { input: { saved: toMap(), fetchedAt, currency: "EUR" } },
  ).start();
  const context = () => actor.getSnapshot().context;
  return {
    saves,
    server: () => server,
    enter: (id: string) => actor.send({ type: "enter", id }),
    leave: (id: string) => actor.send({ type: "leave", id }),
    type: (id: string, text: string) => actor.send({ type: "type", id, text }),
    submit: () => actor.send({ type: "submit" }),
    /** Someone else saves an amount. This page doesn't know yet. */
    other: (id: string, amount: number | null) => {
      server = { ...server, [id]: amount };
    },
    /** Someone else deletes what the field belongs to. */
    remove: (id: string) => {
      server = Object.fromEntries(Object.entries(server).filter(([key]) => key !== id));
    },
    fetch: () => {
      fetchedAt += 1;
      actor.send({ type: "fetched", saved: toMap(), fetchedAt });
    },
    /** The page is drawn again, without fresh data. */
    render: (saved: Amounts) =>
      actor.send({ type: "fetched", saved: new Map(Object.entries(saved)), fetchedAt }),
    text: (id: string) => amountField(context(), id).text,
    changed: () => amountChanges(context()).map(({ id }) => id),
    error: () => context().error,
    isSaving: () => actor.getSnapshot().matches("saving"),
  };
}

const IDS = ["food", "fun"];
const id = () => fc.constantFrom(...IDS);
const step = () =>
  fc.oneof(
    fc.record({ do: fc.constant("enter" as const), id: id() }),
    fc.record({ do: fc.constant("leave" as const), id: id() }),
    fc.record({
      do: fc.constant("type" as const),
      id: id(),
      // Few amounts, so that they often are the saved one, or someone else's.
      text: fc.constantFrom("", "3", "30", "30.0", "40", "4.", "1,234"),
    }),
    fc.record({
      do: fc.constant("other" as const),
      id: id(),
      amount: fc.constantFrom(null, 300, 3000, 4000),
    }),
    fc.record({ do: fc.constantFrom("fetch" as const, "submit", "succeed", "fail", "lose") }),
  );

describe("amountFieldsMachine", () => {
  test.prop([fc.array(step(), { maxLength: 40 })])(
    "never mixes with typing, never sends more than was typed, and ends with what is saved",
    async (steps) => {
      const fields = start({ food: 3000, fun: null });
      const typed = new Set<string>();
      let focused: string | null = null;
      let ended = 0;

      for (const current of steps) {
        const before = focused === null ? null : fields.text(focused);
        const saves = fields.saves.length;
        switch (current.do) {
          case "enter":
          case "leave": {
            const shown = fields.text(current.id);
            // A browser leaves one field before it enters the next.
            if (focused !== null && focused !== current.id) {
              fields.leave(focused);
            }
            fields[current.do](current.id);
            focused = current.do === "enter" ? current.id : null;
            if (current.do === "enter") {
              expect(fields.text(current.id)).toBe(shown);
            }
            break;
          }
          case "type":
            if (focused !== null && focused !== current.id) {
              fields.leave(focused);
            }
            fields.type(current.id, current.text);
            typed.add(current.id);
            focused = current.id;
            expect(fields.text(current.id)).toBe(current.text);
            continue;
          case "other":
            fields.other(current.id, current.amount);
            break;
          case "fetch":
          case "submit":
            fields[current.do]();
            break;
          default:
            if (fields.isSaving()) {
              await fields.saves[ended]?.[current.do]();
              ended += 1;
            }
        }
        if (focused !== null && current.do !== "enter") {
          expect(fields.text(focused)).toBe(before);
        }
        for (const save of fields.saves.slice(saves)) {
          expect(Object.keys(save.sent).filter((sent) => !typed.has(sent))).toEqual([]);
        }
      }

      if (fields.isSaving()) {
        await fields.saves[ended]?.succeed();
      }
      if (focused !== null) {
        fields.leave(focused);
      }
      fields.fetch();
      const changed = fields.changed();
      for (const [name, amount] of Object.entries(fields.server())) {
        if (!changed.includes(name)) {
          expect(fields.text(name)).toBe(amount === null ? "" : (amount / 100).toFixed(2));
        }
      }
    },
  );

  describe.each<[string, ...Array<"submit" | "succeed" | "fail" | "lose" | "fetch">]>([
    ["before a save"],
    ["during a save", "submit"],
    ["after a save", "submit", "succeed"],
    ["after a failed save", "submit", "fail"],
    ["after a failed save and a fetch", "submit", "fail", "fetch"],
    ["after a lost answer", "submit", "lose"],
    ["after a lost answer and a fetch", "submit", "lose", "fetch"],
  ])("%s", (_, ...steps) => {
    async function startAndEnter(id: string) {
      const fields = start({ food: 3000, fun: 1000 });
      fields.type("food", "40");
      fields.leave("food");
      fields.enter(id);
      for (const current of steps) {
        if (current === "submit" || current === "fetch") {
          fields[current]();
        } else {
          await fields.saves[0]?.[current]();
        }
      }
      return fields;
    }

    it.each([
      ["food", "40"],
      ["fun", "10.00"],
    ])("doesn't change the text of %s while someone is in it", async (id, text) => {
      const fields = await startAndEnter(id);
      expect(fields.text(id)).toBe(text);
      fields.other(id, 7700);
      fields.fetch();
      expect(fields.text(id)).toBe(text);
    });

    it.each(IDS)("keeps what is typed in %s when it's left and entered again", async (id) => {
      const fields = await startAndEnter(id);
      fields.type(id, "4.");
      fields.leave(id);
      fields.enter(id);
      expect(fields.text(id)).toBe("4.");
    });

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
    expect(fields.changed()).toEqual(["fun"]);
    fields.submit();
    expect(fields.saves[1]?.sent).toEqual({ fun: 2000 });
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
      expect(fields.changed()).toEqual(["food", "fun"]);
      expect(fields.error()).toBeNull();
      fields.submit();
      expect(fields.saves[1]?.sent).toEqual({ food: 3000, fun: 2000 });
    },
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
    // The last save did fail.
    expect(fields.error()).toEqual(new Error("No connection."));

    fields.type("food", "30");
    fields.leave("food");
    expect(fields.text("food")).toBe("30");
    fields.submit();
    expect(fields.saves[2]?.sent).toEqual({ food: 3000 });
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
    expect(fields.saves[1]?.sent).toEqual({ fun: 2000 });
    fields.fetch();
    expect(fields.text("food")).toBe("30");
    expect(fields.changed()).toEqual(["food"]);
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
    // Someone else saves the same, which doesn't make the whole save a success.
    fields.other("fun", 2000);
    fields.other("food", 5000);
    fields.fetch();
    fields.fetch();
    expect(fields.error()).toEqual(new Error("No connection."));
    expect(fields.changed()).toEqual([]);
    fields.leave("food");
    expect(fields.text("food")).toBe("50.00");

    // What was sent then doesn't matter any more.
    fields.type("food", "60");
    fields.other("food", 4000);
    fields.fetch();
    fields.type("food", "50");
    expect(fields.changed()).toEqual([]);
  });

  it("saves one at a time, and nothing without a change or with an unclear one", async () => {
    const fields = start({ food: 3000, fun: null });
    fields.submit();
    fields.type("food", "30.0");
    fields.submit();
    fields.type("food", "40");
    fields.type("fun", "1,234");
    fields.submit();
    expect(fields.saves).toEqual([]);

    fields.type("fun", "");
    fields.submit();
    fields.submit();
    expect(fields.saves.map(({ sent }) => sent)).toEqual([{ food: 4000 }]);
  });

  it("counts the amount it started from, or someone else's new one, as no change", () => {
    const fields = start({ food: 3000, fun: null });
    fields.type("food", "300");
    fields.other("food", 5000);
    fields.fetch();
    fields.type("food", "30");
    expect(fields.changed()).toEqual([]);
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
    expect(fields.changed()).toEqual([]);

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

    expect(fields.changed()).toEqual(["food"]);
    expect(fields.text("fun")).toBe("20.00");
  });

  it("keeps the changes of a failed save, and forgets its error with the next one", async () => {
    const fields = start({ food: 3000, fun: null });
    fields.type("food", "40");
    fields.leave("food");
    fields.submit();
    await fields.saves[0]?.fail();
    expect(fields.error()).toEqual(new Error("No connection."));
    expect(fields.text("food")).toBe("40");

    fields.submit();
    expect(fields.error()).toBeNull();
    expect(fields.saves[1]?.sent).toEqual({ food: 4000 });
  });
});
