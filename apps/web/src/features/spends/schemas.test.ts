import { describe, expect, it } from "vite-plus/test";

import { spendInput } from "./schemas.ts";

const spend = { amount: 500, categoryId: null, date: "2026-12-21", note: null };

describe("the spend form's input", () => {
  it("links to a bill, or to none", () => {
    expect(spendInput.parse({ ...spend, billId: "rent" }).billId).toBe("rent");
    expect(spendInput.parse({ ...spend, billId: null }).billId).toBeNull();
  });

  it("leaves the bill alone when none is sent", () => {
    expect(spendInput.parse(spend).billId).toBeUndefined();
  });

  it("rejects an empty bill id", () => {
    expect(spendInput.safeParse({ ...spend, billId: "" }).success).toBeFalsy();
  });
});
