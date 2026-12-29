import { fc, test } from "@fast-check/vitest";
import { describe, expect, it } from "vite-plus/test";

import { chunk, rowsPerStatement } from "./chunk.ts";

describe(chunk, () => {
  it("splits items into groups of at most the given size", () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toStrictEqual([[1, 2], [3, 4], [5]]);
  });

  it("returns no groups for no items", () => {
    expect(chunk([], 3)).toStrictEqual([]);
  });
});

describe(rowsPerStatement, () => {
  it("keeps every statement within D1's 100 bound values", () => {
    expect(rowsPerStatement(3)).toBe(33);
    expect(rowsPerStatement(1, 1)).toBe(99);
  });
});

describe("chunk, for any list", () => {
  test.prop([fc.array(fc.integer()), fc.integer({ min: 1, max: 100 })])(
    "loses nothing, keeps the order and never goes over the size",
    (items, size) => {
      const groups = chunk(items, size);

      expect(groups.flat()).toStrictEqual(items);
      expect(
        groups.every((group) => group.length > 0 && group.length <= size)
      ).toBeTruthy();
    }
  );
});
