type HeatLevel = 0 | 1 | 2 | 3 | 4;

export interface HeatDay {
  date: string;
  total: number;
  level: HeatLevel;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const SPEND_LEVELS = [1, 2, 3, 4] as const;
const WEEKS = 53;

const monthName = new Intl.DateTimeFormat("en", {
  month: "short",
  timeZone: "UTC",
});

const toTime = (date: string) => Date.parse(`${date}T00:00:00Z`);
const toDate = (time: number) => new Date(time).toISOString().slice(0, 10);

/** The Monday that starts the first column: 52 weeks before this week's Monday. */
export const heatmapStart = (today: string) => {
  const time = toTime(today);
  const sinceMonday = (new Date(time).getUTCDay() + 6) % 7;

  return toDate(time - (sinceMonday + (WEEKS - 1) * 7) * DAY_MS);
};

const levelFor = (total: number, sorted: number[]) => {
  const index = sorted.filter((value) => value <= total).length - 1;
  const rank = sorted.length > 1 ? index / (sorted.length - 1) : 1;

  return SPEND_LEVELS[Math.min(3, Math.floor(rank * 4))] ?? 4;
};

/**
 * Lays out a year of daily spend totals as GitHub-style week columns. Days are shaded by their rank,
 * in quarters, so one big day (rent) doesn't make every other day look empty. Dates are
 * "YYYY-MM-DD" in UTC. A week starts on Monday, and its days outside the last year are null.
 */
export const buildHeatmap = (
  today: string,
  totals: readonly { date: string; total: number }[]
) => {
  const end = toTime(today);
  const oneYearAgo = new Date(end);
  oneYearAgo.setUTCFullYear(oneYearAgo.getUTCFullYear() - 1);
  const first = oneYearAgo.getTime() + DAY_MS;

  const shown = totals.filter(
    (row) => toTime(row.date) >= first && toTime(row.date) <= end
  );

  const byDate = new Map(shown.map((row) => [row.date, row.total]));

  const sorted = shown
    .flatMap((row) => (row.total > 0 ? [row.total] : []))
    .toSorted((a, b) => a - b);

  const start = toTime(heatmapStart(today));

  return Array.from({ length: WEEKS }, (_week, week) => {
    const days = Array.from({ length: 7 }, (_day, day) => {
      const time = start + (week * 7 + day) * DAY_MS;

      if (time < first || time > end) {
        return null;
      }

      const date = toDate(time);
      const total = byDate.get(date) ?? 0;

      const level: HeatLevel = total > 0 ? levelFor(total, sorted) : 0;

      return { date, total, level } satisfies HeatDay;
    });

    const firstOfMonth = days.find((day) => day?.date.endsWith("-01") === true);

    return {
      month: firstOfMonth ? monthName.format(toTime(firstOfMonth.date)) : null,
      days,
    };
  });
};
