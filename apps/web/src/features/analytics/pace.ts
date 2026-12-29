interface PacePoint {
  date: string;
  spent: number | null;
  projected: number | null;
}

export type PaceOutcome =
  | { kind: "no-income" }
  | { kind: "over"; by: number }
  | { kind: "runs-out"; date: string }
  | { kind: "lasts"; left: number };

interface Pace {
  spent: number;
  limit: number | null;
  points: PacePoint[];
  outcome: PaceOutcome;
}

/** A day's spends: all of them, and those that don't pay a bill. */
interface PaceDay {
  date: string;
  total: number;
  everyday: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

const toTime = (date: string) => Date.parse(`${date}T00:00:00Z`);
const toDate = (time: number) => new Date(time).toISOString().slice(0, 10);

const daysBetween = (start: string, end: string) => {
  const first = toTime(start);
  const length = (toTime(end) - first) / DAY_MS + 1;

  return Array.from({ length }, (_, index) => toDate(first + index * DAY_MS));
};

const clamp = (date: string, min: string, max: string) => {
  if (date < min) {
    return min;
  }

  return date > max ? max : date;
};

const sumOf = (days: readonly PaceDay[], field: "total" | "everyday") =>
  days.reduce((sum, day) => sum + day[field], 0);

/**
 * Projects a period's spending to its last day. Bills count as spent, but not toward the pace: rent
 * paid on day 1 is no daily habit. Dates are "YYYY-MM-DD" in UTC, amounts are minor units.
 *
 * `limit` is what can be spent before the money ends, null without income. In `points`, `spent` is
 * the running total through today and `projected` goes on from today. Both hold today, or the last
 * day of a finished period. A period that hasn't started has only `projected`.
 */
export const buildPace = ({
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
  days: readonly PaceDay[];
}) => {
  const soFar = days.filter((day) => day.date <= today);
  const upcoming = days.filter((day) => day.date > today);
  const spentSoFar = sumOf(soFar, "total");
  const everydaySoFar = sumOf(soFar, "everyday");
  const elapsed = Math.max(1, daysBetween(startDate, today).length);

  const from = clamp(today, startDate, endDate);

  const projection = daysBetween(from, endDate).map((date, daysAhead) => ({
    date,
    amount:
      spentSoFar +
      sumOf(
        upcoming.filter((day) => day.date <= date),
        "total"
      ) +
      (everydaySoFar * daysAhead) / elapsed,
  }));

  const projectedOn = new Map(
    projection.map((day) => [day.date, Math.round(day.amount)])
  );

  const points = daysBetween(startDate, endDate).map((date) => ({
    date,
    spent:
      date <= today
        ? sumOf(
            soFar.filter((day) => day.date <= date),
            "total"
          )
        : null,
    projected: projectedOn.get(date) ?? null,
  }));

  const limit = earned === 0 ? null : earned - toPay;

  return {
    limit,
    points,
    spent: spentSoFar,
    outcome: outcomeOf(limit, spentSoFar, projection),
  } satisfies Pace;
};

const outcomeOf = (
  limit: number | null,
  spentSoFar: number,
  projection: readonly { date: string; amount: number }[]
) => {
  if (limit === null) {
    return { kind: "no-income" } satisfies PaceOutcome;
  }

  if (spentSoFar > limit) {
    return { kind: "over", by: spentSoFar - limit } satisfies PaceOutcome;
  }

  const atEnd = projection.at(-1)?.amount ?? spentSoFar;

  const runsOut =
    atEnd > limit ? projection.find((day) => day.amount >= limit) : undefined;

  return (
    runsOut
      ? { kind: "runs-out", date: runsOut.date }
      : { kind: "lasts", left: Math.round(limit - atEnd) }
  ) satisfies PaceOutcome;
};
