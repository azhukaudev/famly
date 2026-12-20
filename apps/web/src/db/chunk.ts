// D1 allows at most 100 bound values in one statement.
const MAX_BOUND_VALUES = 100;

/** How many rows fit in one statement, after `reserved` other bound values. */
export function rowsPerStatement(valuesPerRow: number, reserved = 0): number {
  return Math.floor((MAX_BOUND_VALUES - reserved) / valuesPerRow);
}

/** Splits items into groups of at most `size`. */
export function chunk<T>(items: ReadonlyArray<T>, size: number): Array<Array<T>> {
  const groups: Array<Array<T>> = [];
  for (let start = 0; start < items.length; start += size) {
    groups.push(items.slice(start, start + size));
  }
  return groups;
}
