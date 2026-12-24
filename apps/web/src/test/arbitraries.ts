import { fc } from "@fast-check/vitest";

import { CURRENCY_CODES } from "#/lib/money.ts";

import { shiftDays } from "./dates.ts";

// Random inputs for property tests, within what the app accepts.

export const currency = () => fc.constantFrom(...CURRENCY_CODES);

/** Minor units, up to the most the server takes. */
export const amount = () => fc.integer({ min: 1, max: 1_000_000_000_000 });

export const date = () =>
  fc.integer({ min: 0, max: 36_524 }).map((days) => shiftDays("2000-01-01", days));

export const period = () =>
  fc
    .record({ startDate: date(), length: fc.integer({ min: 1, max: 400 }) })
    .map(({ startDate, length }) => ({ startDate, endDate: shiftDays(startDate, length - 1) }));
