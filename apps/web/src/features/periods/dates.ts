// Date helpers for periods. A period's start and end dates are both inclusive.
// All dates are "YYYY-MM-DD" strings, so time zones never shift them.

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function iso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function format(date: Date, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat("en", { ...options, timeZone: "UTC" }).format(date);
}

type DateRange = { startDate: string; endDate: string };

function parse(date: string): Date {
  return new Date(`${date}T00:00:00Z`);
}

function addDays(date: string, days: number): string {
  return iso(new Date(parse(date).getTime() + days * 24 * 60 * 60 * 1000));
}

/** The same day one month later; a shorter month uses its last day (Jan 31 -> Feb 28). */
function addMonth(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  const next = new Date(Date.UTC(year, month, 1));
  const y = next.getUTCFullYear();
  const m = next.getUTCMonth() + 1;
  return iso(new Date(Date.UTC(y, m - 1, Math.min(day, daysInMonth(y, m)))));
}

/** Dates for a new period: right after the latest one (or today), lasting one month. */
export function suggestNextPeriod(
  latestEnd: string | null,
  today: string,
): { start: string; end: string } {
  const start = latestEnd ? addDays(latestEnd, 1) : today;
  return { start, end: addDays(addMonth(start), -1) };
}

/** True when two periods share at least one day. Touching periods don't overlap. */
export function periodsOverlap(a: DateRange, b: DateRange): boolean {
  return a.startDate <= b.endDate && a.endDate >= b.startDate;
}

/** "Jul 1 – Jul 14", or "Dec 15, 2026 – Jan 14, 2027" across years. */
export function formatPeriodDates(startDate: string, endDate: string): string {
  const sameYear = startDate.slice(0, 4) === endDate.slice(0, 4);
  const options: Intl.DateTimeFormatOptions = sameYear
    ? { month: "short", day: "numeric" }
    : { month: "short", day: "numeric", year: "numeric" };
  return `${format(parse(startDate), options)} – ${format(parse(endDate), options)}`;
}

/** The period's name, or its dates when it has none. */
export function periodDisplayName(period: DateRange & { name: string | null }): string {
  const name = period.name?.trim();
  return name ? name : formatPeriodDates(period.startDate, period.endDate);
}
