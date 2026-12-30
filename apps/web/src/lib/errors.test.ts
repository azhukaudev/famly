import { describe, expect, it } from "vite-plus/test";

import {
  errorText,
  isForeignKeyViolation,
  isBudgetOverlap,
  shownError,
  UserError,
} from "./errors.ts";

describe(shownError, () => {
  it("passes on what is meant for people, without its cause", () => {
    const error = new UserError("Pick a date", { cause: new Error("SQL") });

    expect(shownError(error)).toStrictEqual(new Error("Pick a date"));
  });

  it("keeps any other error to itself", () => {
    const shown = shownError(new Error("select * from user"));

    expect(shown).toStrictEqual(new Error("Something went wrong. Try again."));
    expect(shown.stack).not.toContain("select");
  });
});

describe(errorText, () => {
  it("says what the server says", () => {
    expect(errorText(new Error("Pick a date"))).toBe("Pick a date");
  });

  it("explains a request that never arrived", () => {
    expect(errorText(new TypeError("Failed to fetch"))).toBe(
      "Can't reach Famly. Check your connection and try again."
    );
  });
});

describe(isForeignKeyViolation, () => {
  it("finds the SQLite message, also in a cause", () => {
    const d1 = new Error(
      "D1_ERROR: FOREIGN KEY constraint failed: SQLITE_CONSTRAINT"
    );

    expect(isForeignKeyViolation(d1)).toBeTruthy();
    expect(
      isForeignKeyViolation(new Error("Failed query", { cause: d1 }))
    ).toBeTruthy();
  });

  it("is false for other errors", () => {
    expect(
      isForeignKeyViolation(new Error("UNIQUE constraint failed: bill.name"))
    ).toBeFalsy();
    expect(isForeignKeyViolation("FOREIGN KEY constraint failed")).toBeFalsy();
  });
});

describe(isBudgetOverlap, () => {
  it("finds the triggers' message, also in a cause", () => {
    const d1 = new Error("D1_ERROR: budgets overlap: SQLITE_CONSTRAINT");

    expect(
      isBudgetOverlap(new Error("Failed query", { cause: d1 }))
    ).toBeTruthy();
  });

  it("is false for other errors", () => {
    expect(
      isBudgetOverlap(new Error("FOREIGN KEY constraint failed"))
    ).toBeFalsy();
  });
});
