import { beforeEach, describe, expect, it } from "vite-plus/test";

import { category, family } from "#/db/schema.ts";

import { resetTestDb, sql, testDb } from "./db.ts";
import { runAllOrders, runInTurn } from "./orders.ts";
import type { Run } from "./orders.ts";

beforeEach(async () => {
  await resetTestDb();
  await sql(
    "insert into family (id, name, currency, invite_code) values ('family-a', 'a', 'EUR', 'a')",
  );
});

/** Adds a category only when there is none: safe alone, but not when two do it at once. */
const addFirst = (name: string) => async () => {
  const rows = await testDb.select({ id: category.id }).from(category);
  if (rows.length === 0) {
    await testDb.insert(category).values({ familyId: "family-a", name });
  }
};

const twoAtOnce = {
  setUp: async () => {
    await sql("delete from category");
  },
  requests: [addFirst("one"), addFirst("two")],
  check: async () => ((await sql("select id from category")).length > 1 ? "two categories" : null),
};

const orders = (runs: Array<Run>) => runs.map(({ order }) => order.join("")).sort();

describe("runAllOrders", () => {
  it("runs every order, and finds the ones that break", async () => {
    const runs = await runAllOrders(twoAtOnce, { skipSame: false });

    // One after another, the second request only reads.
    expect(orders(runs)).toEqual(["001", "0101", "0110", "1001", "1010", "110"]);
    expect(orders(runs.filter(({ broken }) => broken !== null))).toEqual([
      "0101",
      "0110",
      "1001",
      "1010",
    ]);
  });

  it("skips only orders that swap two reads in a row", async () => {
    const runs = await runAllOrders(twoAtOnce);

    expect(orders(runs)).toEqual(["001", "0101", "0110", "110"]);
  });

  it("fails when a request waits for something else", async () => {
    const forever = { ...twoAtOnce, requests: [() => new Promise<void>(() => {})] };

    await expect(runAllOrders(forever)).rejects.toThrow("waits for something other");
  });

  it("treats a batch as one step", async () => {
    const [run] = await runAllOrders({
      ...twoAtOnce,
      requests: [
        async () => {
          await testDb.batch([
            testDb.insert(category).values({ familyId: "family-a", name: "one" }),
            testDb.select({ id: family.id }).from(family),
          ]);
        },
      ],
    });

    expect(run?.steps).toEqual(["A: insert category + select family"]);
  });
});

describe("runInTurn", () => {
  it("finishes one request before it starts the next", async () => {
    const run = await runInTurn(twoAtOnce, [1, 0]);

    expect(run.steps).toEqual(["B: select category", "B: insert category", "A: select category"]);
    expect(run.broken).toBeNull();
  });
});
