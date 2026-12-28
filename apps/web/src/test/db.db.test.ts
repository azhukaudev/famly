import { inArray } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vite-plus/test";

import { category } from "#/db/schema.ts";
import { beforeStatement, resetTestDb, sql, testDb } from "#/test/db.ts";

import { addCategory, addFamily } from "./seed.ts";
import { withoutWrites } from "./statements.ts";

// What the other database tests count on. Runs on both test databases: the one for Node and D1.

beforeEach(async () => {
  await resetTestDb();
});

const names = async () =>
  (await sql("select name from category order by name")).map(({ name }) => name);

const add = (familyId: string, name: string) =>
  testDb.insert(category).values({ id: name, familyId, name });

const withIds = (count: number) =>
  testDb
    .select()
    .from(category)
    .where(
      inArray(
        category.id,
        Array.from({ length: count }, (_, index) => `${index}`),
      ),
    );

describe("the test database", () => {
  it("is empty again after a reset", async () => {
    const { familyId } = await addFamily("a");
    await addCategory(familyId, "food");

    await resetTestDb();

    expect(await names()).toEqual([]);
    expect(await sql("select count(*) as rows from user")).toEqual([{ rows: 0 }]);
  });

  it("takes at most 100 values in a statement", async () => {
    expect(await withIds(100)).toEqual([]);
    await expect(withIds(101)).rejects.toHaveProperty(
      "cause.message",
      expect.stringContaining("too many SQL variables"),
    );
  });

  it("saves all of a batch or nothing", async () => {
    const { familyId } = await addFamily("a");

    await expect(testDb.batch([add(familyId, "food"), add(familyId, "food")])).rejects.toThrow(
      /unique/i,
    );
    expect(await names()).toEqual([]);

    await testDb.batch([add(familyId, "food"), add(familyId, "pets")]);
    expect(await names()).toEqual(["food", "pets"]);
  });
});

describe("beforeStatement", () => {
  it("runs its action once, before the statement", async () => {
    const { familyId } = await addFamily("a");
    const seen: Array<unknown> = [];
    beforeStatement(/^insert into "category"/, async () => {
      seen.push(await names());
    });

    await testDb.select().from(category);
    expect(seen).toEqual([]);
    await add(familyId, "food");
    await add(familyId, "pets");
    expect(seen).toEqual([[]]);
  });

  it("runs it before a whole batch", async () => {
    const { familyId } = await addFamily("a");
    let seen: Array<unknown> | null = null;
    beforeStatement(/^delete from "category"/, async () => {
      seen = await names();
    });

    await testDb.batch([add(familyId, "food"), testDb.delete(category)]);

    expect(seen).toEqual([]);
  });
});

describe("withoutWrites", () => {
  it("lets reads through, and refuses writes, alone or in a batch", async () => {
    const { familyId } = await addFamily("a");
    const refused = "a GET server function can't change data";

    expect(await withoutWrites(async () => testDb.select().from(category))).toEqual([]);
    await expect(withoutWrites(async () => add(familyId, "food"))).rejects.toHaveProperty(
      "cause.message",
      expect.stringContaining(refused),
    );
    await expect(
      withoutWrites(async () =>
        testDb.batch([testDb.select().from(category), add(familyId, "food")]),
      ),
    ).rejects.toThrow(refused);
    expect(await names()).toEqual([]);
  });
});
