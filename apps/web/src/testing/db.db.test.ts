import { eq, inArray } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vite-plus/test";

import { category } from "#/db/schema.ts";
import { beforeStatement, resetTestDb, sql, db } from "#/testing/db.ts";

import { addCategory, addFamily } from "./seed.ts";
import { withoutWrites } from "./statements.ts";

const names = async () => {
  const categories = await sql("select name from category order by name");

  return categories.map(({ name }) => name);
};

const add = (familyId: string, name: string) =>
  db.insert(category).values({ id: name, familyId, name });

const withIds = (count: number) =>
  db
    .select()
    .from(category)
    .where(
      inArray(
        category.id,
        Array.from({ length: count }, (_, index) => `${index}`)
      )
    );

describe("both test databases", () => {
  beforeEach(async () => {
    await resetTestDb();
  });

  describe("the test database", () => {
    it("is empty again after a reset", async () => {
      const { familyId } = await addFamily("a");
      await addCategory(familyId, "food");

      await resetTestDb();

      await expect(names()).resolves.toStrictEqual([]);
      await expect(
        sql("select count(*) as rows from user")
      ).resolves.toStrictEqual([{ rows: 0 }]);
    });

    it("takes at most 100 values in a statement", async () => {
      await expect(withIds(100)).resolves.toStrictEqual([]);
      await expect(withIds(101)).rejects.toHaveProperty(
        "cause.message",
        expect.stringContaining("too many SQL variables")
      );
    });

    it("saves all of a batch or nothing", async () => {
      const { familyId } = await addFamily("a");

      await expect(
        db.batch([add(familyId, "food"), add(familyId, "food")])
      ).rejects.toThrow(/unique/iu);
      await expect(names()).resolves.toStrictEqual([]);

      await db.batch([add(familyId, "food"), add(familyId, "pets")]);

      await expect(names()).resolves.toStrictEqual(["food", "pets"]);
    });
  });

  describe(beforeStatement, () => {
    it("runs its action once, before the statement", async () => {
      const { familyId } = await addFamily("a");
      const seen: unknown[] = [];
      beforeStatement(/^insert into "category"/u, async () => {
        seen.push(await names());
      });

      await db.select().from(category);

      expect(seen).toStrictEqual([]);

      await add(familyId, "food");
      await add(familyId, "pets");

      expect(seen).toStrictEqual([[]]);
    });

    it("runs it before a whole batch", async () => {
      const { familyId } = await addFamily("a");
      let seen: unknown[] | null = null;
      beforeStatement(/^delete from "category"/u, async () => {
        seen = await names();
      });

      await db.batch([
        add(familyId, "food"),
        db.delete(category).where(eq(category.familyId, familyId)),
      ]);

      expect(seen).toStrictEqual([]);
    });
  });

  describe(withoutWrites, () => {
    it("lets reads through, and refuses writes, alone or in a batch", async () => {
      const { familyId } = await addFamily("a");
      const refused = "a GET server function can't change data";

      await expect(
        withoutWrites(async () => await db.select().from(category))
      ).resolves.toStrictEqual([]);
      await expect(
        withoutWrites(async () => await add(familyId, "food"))
      ).rejects.toHaveProperty(
        "cause.message",
        expect.stringContaining(refused)
      );
      await expect(
        withoutWrites(
          async () =>
            await db.batch([db.select().from(category), add(familyId, "food")])
        )
      ).rejects.toThrow(refused);
      await expect(names()).resolves.toStrictEqual([]);
    });
  });
});
