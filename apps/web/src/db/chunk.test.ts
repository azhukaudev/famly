import { describe, expect, it } from "vite-plus/test";

import { chunk, rowsPerStatement } from "./chunk.ts";

describe("chunk", () => {
  it("splits items into groups of at most the given size", () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });

  it("returns no groups for no items", () => {
    expect(chunk([], 3)).toEqual([]);
  });
});

describe("rowsPerStatement", () => {
  it("keeps every statement within D1's 100 bound values", () => {
    expect(rowsPerStatement(3)).toBe(33);
    expect(rowsPerStatement(1, 1)).toBe(99);
  });
});
