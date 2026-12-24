import { describe, expect, it } from "vite-plus/test";

import { isForeignKeyViolation, isPeriodOverlap } from "./errors.ts";

describe("isForeignKeyViolation", () => {
  it("finds the SQLite message, also in a cause", () => {
    const d1 = new Error("D1_ERROR: FOREIGN KEY constraint failed: SQLITE_CONSTRAINT");
    expect(isForeignKeyViolation(d1)).toBe(true);
    expect(isForeignKeyViolation(new Error("Failed query", { cause: d1 }))).toBe(true);
  });

  it("is false for other errors", () => {
    expect(isForeignKeyViolation(new Error("UNIQUE constraint failed: bill.name"))).toBe(false);
    expect(isForeignKeyViolation("FOREIGN KEY constraint failed")).toBe(false);
  });
});

describe("isPeriodOverlap", () => {
  it("finds the triggers' message, also in a cause", () => {
    const d1 = new Error("D1_ERROR: periods overlap: SQLITE_CONSTRAINT");
    expect(isPeriodOverlap(new Error("Failed query", { cause: d1 }))).toBe(true);
  });

  it("is false for other errors", () => {
    expect(isPeriodOverlap(new Error("FOREIGN KEY constraint failed"))).toBe(false);
  });
});
