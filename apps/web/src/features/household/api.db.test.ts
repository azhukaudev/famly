import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";

import { beforeStatement, resetTestDb, sql } from "#/testing/db.ts";
import { addHousehold, addMember } from "#/testing/seed.ts";
import { loadPage, showHousehold, signInAs } from "#/testing/session.ts";

import {
  createHousehold,
  getViewer,
  listMembers,
  openHousehold,
  updateHousehold,
} from "./api.ts";

const FOXES = {
  id: "0b6d2a0e-54b5-4f6e-9d0c-3a1f0e6c7b52",
  name: "The Foxes",
  currency: "EUR",
};

const names = async () => {
  const members = await listMembers();

  return members.map(({ name }) => name).toSorted();
};

describe("households", () => {
  beforeEach(async () => {
    await resetTestDb();
    signInAs(null);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("are created completely or not at all", async () => {
    await sql(
      "insert into user (id, name, email, email_verified) values ('kim', 'Kim', 'kim@example.com', 0)"
    );
    signInAs("kim");
    beforeStatement(/^insert into "household_member"/u, async () => {
      await sql("delete from user");
    });

    await expect(createHousehold({ data: FOXES })).rejects.toHaveProperty(
      "message",
      expect.stringContaining("FOREIGN KEY")
    );
    await expect(sql("select id from household")).resolves.toStrictEqual([]);
  });

  describe("of someone who is in two", () => {
    const LATER = Date.now() + 60_000;

    beforeEach(async () => {
      await addHousehold("b");
      const { userId } = await addHousehold("a");
      await addMember(userId, "household-b", LATER);
    });

    it("are listed by name, and the one opened last is open", async () => {
      const viewer = await getViewer();

      expect(viewer?.households).toStrictEqual([
        { id: "household-a", name: "a", icon: "house", color: "#64748b" },
        { id: "household-b", name: "b", icon: "house", color: "#64748b" },
      ]);
      expect(viewer?.household?.id).toBe("household-b");
      await expect(names()).resolves.toStrictEqual(["a", "b"]);
    });

    it("stay apart: a page gets and changes the one it shows", async () => {
      showHousehold("household-a");
      await updateHousehold({ data: { name: "The Foxes" } });

      await expect(getViewer()).resolves.toHaveProperty(
        "household.name",
        "The Foxes"
      );
      await expect(names()).resolves.toStrictEqual(["a"]);
      await expect(
        sql("select id, name from household order by id")
      ).resolves.toStrictEqual([
        { id: "household-a", name: "The Foxes" },
        { id: "household-b", name: "b" },
      ]);
    });

    it("stay apart when the person opens the other one while a page loads", async () => {
      vi.setSystemTime(LATER + 1);

      const [viewer, members] = await loadPage(async () => [
        await getViewer(),
        await openHousehold({ data: { id: "household-a" } }).then(names),
      ]);

      expect(viewer?.household?.id).toBe("household-b");
      expect(members).toStrictEqual(["a", "b"]);
      await expect(names()).resolves.toStrictEqual(["a"]);
    });

    it("open next time as they were opened last", async () => {
      vi.setSystemTime(LATER + 1);
      await openHousehold({ data: { id: "household-a" } });

      await expect(getViewer()).resolves.toHaveProperty(
        "household.id",
        "household-a"
      );

      signInAs("user-b");

      await expect(getViewer()).resolves.toHaveProperty(
        "household.id",
        "household-b"
      );
    });
  });

  describe("of someone else", () => {
    beforeEach(async () => {
      await addHousehold("b");
      await addHousehold("a");
    });

    it("can't be opened, or used by a page that names them", async () => {
      await expect(
        openHousehold({ data: { id: "household-b" } })
      ).rejects.toThrow("You are not in this household.");

      showHousehold("household-b");

      await expect(listMembers()).rejects.toThrow(
        "You are not in this household."
      );
      await expect(getViewer()).resolves.toHaveProperty(
        "household.id",
        "household-a"
      );
    });
  });

  it("are only for someone who is signed in, and in one", async () => {
    await expect(listMembers()).rejects.toThrow("You need to sign in.");

    await sql(
      "insert into user (id, name, email, email_verified) values ('kim', 'Kim', 'kim@example.com', 0)"
    );
    signInAs("kim");

    await expect(listMembers()).rejects.toThrow(
      "You need to join a household first."
    );
    await expect(getViewer()).resolves.toMatchObject({
      household: null,
      households: [],
    });
  });

  it("can be created by someone who already has one", async () => {
    await addHousehold("a");
    await sql("update household_member set opened_at = 0");
    await createHousehold({ data: { ...FOXES, currency: "JPY" } });

    const viewer = await getViewer();

    expect(viewer?.household).toMatchObject({
      name: "The Foxes",
      currency: "JPY",
    });
    expect(viewer?.households.map(({ name }) => name)).toStrictEqual([
      "a",
      "The Foxes",
    ]);
  });

  it("are created once when the form is sent again, with what it says now", async () => {
    await addHousehold("a");
    await createHousehold({ data: { ...FOXES, name: "The Foxs" } });
    await sql("update household_member set opened_at = 0");
    await createHousehold({ data: { ...FOXES, currency: "JPY" } });

    const viewer = await getViewer();

    expect(viewer?.households).toHaveLength(2);
    expect(viewer?.household).toMatchObject({ ...FOXES, currency: "JPY" });
  });

  it("can't be taken over by creating one with the same id", async () => {
    await addHousehold("a");
    await createHousehold({ data: FOXES });
    await addHousehold("b");

    await expect(
      createHousehold({ data: { ...FOXES, name: "Mine" } })
    ).rejects.toThrow("You are not in this household.");
    await expect(
      sql("select name from household where id = ?", FOXES.id)
    ).resolves.toStrictEqual([{ name: "The Foxes" }]);
    await expect(getViewer()).resolves.toHaveProperty("households.length", 1);
  });
});
