// Lays out a year of daily spend totals as GitHub-style week columns. Dates are "YYYY-MM-DD"
// strings handled in UTC, like the rest of the app.

export type HeatLevel = 0 | 1 | 2 | 3 | 4;
export type HeatDay = { date: string; total: number; level: HeatLevel };
/** Seven days, Monday first. Null for days outside the last year. */
export type HeatWeek = { month: string | null; days: Array<HeatDay | null> };

const DAY_MS = 24 * 60 * 60 * 1000;
const SPEND_LEVELS = [1, 2, 3, 4] as const;
const WEEKS = 53;
const monthName = new Intl.DateTimeFormat("en", { month: "short", timeZone: "UTC" });

const toTime = (date: string) => Date.parse(`${date}T00:00:00Z`);
const toDate = (time: number) => new Date(time).toISOString().slice(0, 10);

/** The Monday that starts the first column: 52 weeks before this week's Monday. */
export function heatmapStart(today: string): string {
  const time = toTime(today);
  const sinceMonday = (new Date(time).getUTCDay() + 6) % 7;
  return toDate(time - (sinceMonday + (WEEKS - 1) * 7) * DAY_MS);
}

/**
 * Shades by rank among days with spends, in quarters, so one big day (rent) doesn't make every
 * other day look empty.
 */
function levelFor(total: number, sorted: Array<number>): HeatLevel {
  if (total <= 0) {
    return 0;
  }
  // Ties take the top of their group, so equal days shade like the biggest of them.
  const index = sorted.filter((value) => value <= total).length - 1;
  const rank = sorted.length > 1 ? index / (sorted.length - 1) : 1;
  return SPEND_LEVELS[Math.min(3, Math.floor(rank * 4))] ?? 4;
}

export function buildHeatmap(
  today: string,
  totals: ReadonlyArray<{ date: string; total: number }>,
): Array<HeatWeek> {
  // A year back from today, exclusive, so no calendar day shows twice. On a Monday in a leap
  // year that's one day more than 53 columns hold, so the grid starts a day later.
  const end = toTime(today);
  const oneYearAgo = new Date(end);
  oneYearAgo.setUTCFullYear(oneYearAgo.getUTCFullYear() - 1);
  const first = oneYearAgo.getTime() + DAY_MS;

  // Only shown days count toward the shading.
  const shown = totals.filter((row) => toTime(row.date) >= first && toTime(row.date) <= end);
  const byDate = new Map(shown.map((row) => [row.date, row.total]));
  const sorted = shown.flatMap((row) => (row.total > 0 ? [row.total] : [])).sort((a, b) => a - b);

  const start = toTime(heatmapStart(today));
  return Array.from({ length: WEEKS }, (_, week) => {
    const days = Array.from({ length: 7 }, (_, day): HeatDay | null => {
      const time = start + (week * 7 + day) * DAY_MS;
      if (time < first || time > end) {
        return null;
      }
      const date = toDate(time);
      const total = byDate.get(date) ?? 0;
      return { date, total, level: levelFor(total, sorted) };
    });
    const firstOfMonth = days.find((day) => day?.date.endsWith("-01"));
    return { month: firstOfMonth ? monthName.format(toTime(firstOfMonth.date)) : null, days };
  });
}
