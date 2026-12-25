// Projects a period's spending to its last day. Dates are "YYYY-MM-DD" strings handled in UTC,
// like the rest of the app. Amounts are minor units.

/**
 * `spent` is the running total through today, `projected` goes on from today. Both hold today, or
 * the last day of a finished period. A period that hasn't started has only `projected`.
 */
type PacePoint = { date: string; spent: number | null; projected: number | null };

export type PaceOutcome =
  | { kind: "no-income" }
  | { kind: "over"; by: number }
  | { kind: "runs-out"; date: string }
  | { kind: "lasts"; left: number };

type Pace = {
  /** All that was spent through today. */
  spent: number;
  /** What can be spent before the money ends. Null without income. */
  limit: number | null;
  points: Array<PacePoint>;
  outcome: PaceOutcome;
};

/** A day's spends: all of them, and those that don't pay a bill. */
type PaceDay = { date: string; total: number; everyday: number };

const DAY_MS = 24 * 60 * 60 * 1000;

const toTime = (date: string) => Date.parse(`${date}T00:00:00Z`);
const toDate = (time: number) => new Date(time).toISOString().slice(0, 10);

/** Every day from start to end, both inclusive. */
function daysBetween(start: string, end: string) {
  const first = toTime(start);
  const length = (toTime(end) - first) / DAY_MS + 1;
  return Array.from({ length }, (_, index) => toDate(first + index * DAY_MS));
}

function clamp(date: string, min: string, max: string) {
  if (date < min) {
    return min;
  }
  return date > max ? max : date;
}

function sumOf(days: ReadonlyArray<PaceDay>, field: "total" | "everyday") {
  return days.reduce((sum, day) => sum + day[field], 0);
}

export function buildPace({
  startDate,
  endDate,
  today,
  earned,
  toPay,
  days,
}: {
  startDate: string;
  endDate: string;
  today: string;
  earned: number;
  toPay: number;
  days: ReadonlyArray<PaceDay>;
}): Pace {
  const soFar = days.filter((day) => day.date <= today);
  const upcoming = days.filter((day) => day.date > today);
  const spentSoFar = sumOf(soFar, "total");
  // Bills count as spent but not toward the pace: rent paid on day 1 is not a daily habit.
  const everydaySoFar = sumOf(soFar, "everyday");
  // No days before the period starts, and no everyday spends to divide either.
  const elapsed = Math.max(1, daysBetween(startDate, today).length);

  // A finished period has nothing ahead of its last day, one to come has all of it ahead.
  const from = clamp(today, startDate, endDate);
  const projection = daysBetween(from, endDate).map((date, daysAhead) => ({
    date,
    amount:
      spentSoFar +
      sumOf(
        upcoming.filter((day) => day.date <= date),
        "total",
      ) +
      // Multiplied first, so landing exactly on the limit isn't lost to rounding.
      (everydaySoFar * daysAhead) / elapsed,
  }));
  const projectedOn = new Map(projection.map((day) => [day.date, Math.round(day.amount)]));

  const points = daysBetween(startDate, endDate).map((date) => ({
    date,
    spent:
      date <= today
        ? sumOf(
            soFar.filter((day) => day.date <= date),
            "total",
          )
        : null,
    projected: projectedOn.get(date) ?? null,
  }));

  if (earned === 0) {
    return { spent: spentSoFar, limit: null, points, outcome: { kind: "no-income" } };
  }
  // Overview's Left is earned - spent - to pay, so money ends when spends reach this.
  const limit = earned - toPay;
  return {
    spent: spentSoFar,
    limit,
    points,
    outcome: outcomeOf(limit, spentSoFar, projection),
  };
}

function outcomeOf(
  limit: number,
  spentSoFar: number,
  projection: ReadonlyArray<{ date: string; amount: number }>,
): PaceOutcome {
  if (spentSoFar > limit) {
    return { kind: "over", by: spentSoFar - limit };
  }
  const atEnd = projection.at(-1)?.amount ?? spentSoFar;
  // Reaching the limit only on the last day is enough money, so compare the end first.
  const runsOut = atEnd > limit && projection.find((day) => day.amount >= limit);
  return runsOut
    ? { kind: "runs-out", date: runsOut.date }
    : { kind: "lasts", left: Math.round(limit - atEnd) };
}
