const MAX_BOUND_VALUES = 100;

/** How many rows fit in one statement, after `reserved` other bound values. */
export const rowsPerStatement = (valuesPerRow: number, reserved = 0) =>
  Math.floor((MAX_BOUND_VALUES - reserved) / valuesPerRow);

/** Splits items into groups of at most `size`. */
export const chunk = <T>(items: readonly T[], size: number) => {
  const groups: T[][] = [];

  for (let start = 0; start < items.length; start += size) {
    groups.push(items.slice(start, start + size));
  }

  return groups;
};
