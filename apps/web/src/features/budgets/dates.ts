const daysInMonth = (year: number, month: number) =>
  new Date(Date.UTC(year, month, 0)).getUTCDate();

const iso = (date: Date) => date.toISOString().slice(0, 10);

const format = (date: Date, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en", { ...options, timeZone: "UTC" }).format(date);

interface DateRange {
  startDate: string;
  endDate: string;
}

const parse = (date: string) => new Date(`${date}T00:00:00Z`);

const addDays = (date: string, days: number) =>
  iso(new Date(parse(date).getTime() + days * 24 * 60 * 60 * 1000));

const addMonth = (date: string) => {
  const from = parse(date);

  const next = new Date(
    Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 1, 1)
  );

  const y = next.getUTCFullYear();
  const m = next.getUTCMonth() + 1;

  return iso(
    new Date(Date.UTC(y, m - 1, Math.min(from.getUTCDate(), daysInMonth(y, m))))
  );
};

/** Dates for a new budget: right after the latest one (or today), lasting one month. */
export const suggestNextBudget = (latestEnd: string | null, today: string) => {
  const start = latestEnd === null ? today : addDays(latestEnd, 1);

  return { start, end: addDays(addMonth(start), -1) };
};

/** True when two budgets share at least one day. Touching budgets don't overlap. */
export const budgetsOverlap = (a: DateRange, b: DateRange) =>
  a.startDate <= b.endDate && a.endDate >= b.startDate;

const DAY: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" };
const DAY_AND_YEAR: Intl.DateTimeFormatOptions = { ...DAY, year: "numeric" };

/**
 * "Jul 1 – Jul 14" this year, "Jul 1 – Jul 14, 2025" in another one, and
 * "Dec 15, 2026 – Jan 14, 2027" across years.
 */
export const formatBudgetDates = (
  startDate: string,
  endDate: string,
  thisYear = new Date().getUTCFullYear()
) => {
  const start = parse(startDate);
  const end = parse(endDate);
  const sameYear = start.getUTCFullYear() === end.getUTCFullYear();
  const isThisYear = sameYear && end.getUTCFullYear() === thisYear;

  return `${format(start, sameYear ? DAY : DAY_AND_YEAR)} – ${format(end, isThisYear ? DAY : DAY_AND_YEAR)}`;
};

/** The budget's name, or its dates when it has none. */
export const budgetDisplayName = (
  budget: DateRange & { name: string | null }
) => {
  const name = budget.name?.trim() ?? "";

  return name === ""
    ? formatBudgetDates(budget.startDate, budget.endDate)
    : name;
};
