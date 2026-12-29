import { beforeEach, describe, expect, it } from "vite-plus/test";

import { category, household } from "#/db/schema.ts";

import { resetTestDb, sql, db } from "./db.ts";
import { runAllOrders, runInTurn } from "./orders.ts";
import type { Run } from "./orders.ts";

const addFirst = (name: string) => async () => {
  const rows = await db.select({ id: category.id }).from(category);

  if (rows.length === 0) {
    await db.insert(category).values({ householdId: "household-a", name });
  }
};

const twoAtOnce = {
  setUp: async () => {
    await sql("delete from category");
  },
  requests: [addFirst("one"), addFirst("two")],
  check: async () => {
    const categories = await sql("select id from category");

    return categories.length > 1 ? "two categories" : null;
  },
};

const orders = (runs: Run[]) =>
  runs.map(({ order }) => order.join("")).toSorted();

describe("running requests in every order", () => {
  beforeEach(async () => {
    await resetTestDb();
    await sql(
      "insert into household (id, name, currency, invite_code) values ('household-a', 'a', 'EUR', 'a')"
    );
  });

  describe(runAllOrders, () => {
    it("runs every order, and finds the ones that break", async () => {
      const runs = await runAllOrders(twoAtOnce, { skipSame: false });

      expect(orders(runs)).toStrictEqual([
        "001",
        "0101",
        "0110",
        "1001",
        "1010",
        "110",
      ]);
      expect(
        orders(runs.filter(({ broken }) => broken !== null))
      ).toStrictEqual(["0101", "0110", "1001", "1010"]);
    });

    it("skips only orders that swap two reads in a row", async () => {
      const runs = await runAllOrders(twoAtOnce);

      expect(orders(runs)).toStrictEqual(["001", "0101", "0110", "110"]);
    });

    it("fails when a request waits for something else", async () => {
      const forever = {
        ...twoAtOnce,
        requests: [
          async () => {
            await Promise.withResolvers<undefined>().promise;
          },
        ],
      };

      await expect(runAllOrders(forever)).rejects.toThrow(
        "waits for something other"
      );
    });

    it("treats a batch as one step", async () => {
      const [run] = await runAllOrders({
        ...twoAtOnce,
        requests: [
          async () => {
            await db.batch([
              db
                .insert(category)
                .values({ householdId: "household-a", name: "one" }),
              db.select({ id: household.id }).from(household),
            ]);
          },
        ],
      });

      expect(run?.steps).toStrictEqual([
        "A: insert category + select household",
      ]);
    });
  });

  describe(runInTurn, () => {
    it("finishes one request before it starts the next", async () => {
      const run = await runInTurn(twoAtOnce, [1, 0]);

      expect(run.steps).toStrictEqual([
        "B: select category",
        "B: insert category",
        "A: select category",
      ]);
      expect(run.broken).toBeNull();
    });
  });
});
