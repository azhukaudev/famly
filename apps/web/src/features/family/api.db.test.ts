import { beforeEach, describe, expect, it } from "vite-plus/test";

import { beforeStatement, resetTestDb, sql } from "#/testing/db.ts";
import { addFamily } from "#/testing/seed.ts";
import { signInAs } from "#/testing/session.ts";

import { createFamily, joinFamily } from "./api.ts";

describe("families", () => {
  beforeEach(async () => {
    await resetTestDb();
  });

  it.each(["REALCODE", "MADEUPXX"])(
    "tells someone who has a family nothing about the code %s",
    async (code) => {
      await addFamily("b");
      await sql("update family set invite_code = 'REALCODE'");
      await addFamily("a");

      await expect(joinFamily({ data: { code } })).rejects.toThrow(
        "You are already in a family."
      );
    }
  );

  it("are created completely or not at all", async () => {
    await sql(
      "insert into user (id, name, email, email_verified) values ('kim', 'Kim', 'kim@example.com', 0)"
    );
    signInAs("kim");
    beforeStatement(/^insert into "family_member"/u, async () => {
      await sql("delete from user");
    });

    await expect(
      createFamily({ data: { name: "The Foxes", currency: "EUR" } })
    ).rejects.toHaveProperty("message", expect.stringContaining("FOREIGN KEY"));
    await expect(sql("select id from family")).resolves.toStrictEqual([]);
  });
});
