import { beforeEach, describe, expect, it } from "vite-plus/test";

import { beforeStatement, resetTestDb, sql } from "#/testing/db.ts";
import { addHousehold } from "#/testing/seed.ts";
import { signInAs } from "#/testing/session.ts";

import { createHousehold, joinHousehold } from "./api.ts";

describe("households", () => {
  beforeEach(async () => {
    await resetTestDb();
  });

  it.each(["REALCODE", "MADEUPXX"])(
    "tells someone who has a household nothing about the code %s",
    async (code) => {
      await addHousehold("b");
      await sql("update household set invite_code = 'REALCODE'");
      await addHousehold("a");

      await expect(joinHousehold({ data: { code } })).rejects.toThrow(
        "You are already in a household."
      );
    }
  );

  it("are created completely or not at all", async () => {
    await sql(
      "insert into user (id, name, email, email_verified) values ('kim', 'Kim', 'kim@example.com', 0)"
    );
    signInAs("kim");
    beforeStatement(/^insert into "household_member"/u, async () => {
      await sql("delete from user");
    });

    await expect(
      createHousehold({ data: { name: "The Foxes", currency: "EUR" } })
    ).rejects.toHaveProperty("message", expect.stringContaining("FOREIGN KEY"));
    await expect(sql("select id from household")).resolves.toStrictEqual([]);
  });
});
