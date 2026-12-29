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

/** Dates for a new period: right after the latest one (or today), lasting one month. */
export const suggestNextPeriod = (latestEnd: string | null, today: string) => {
  const start = latestEnd === null ? today : addDays(latestEnd, 1);

  return { start, end: addDays(addMonth(start), -1) };
};

/** True when two periods share at least one day. Touching periods don't overlap. */
export const periodsOverlap = (a: DateRange, b: DateRange) =>
  a.startDate <= b.endDate && a.endDate >= b.startDate;

/** "Jul 1 – Jul 14", or "Dec 15, 2026 – Jan 14, 2027" across years. */
export const formatPeriodDates = (startDate: string, endDate: string) => {
  const sameYear = startDate.slice(0, 4) === endDate.slice(0, 4);

  const options: Intl.DateTimeFormatOptions = sameYear
    ? { month: "short", day: "numeric" }
    : { month: "short", day: "numeric", year: "numeric" };

  return `${format(parse(startDate), options)} – ${format(parse(endDate), options)}`;
};

/** The period's name, or its dates when it has none. */
export const periodDisplayName = (
  period: DateRange & { name: string | null }
) => {
  const name = period.name?.trim() ?? "";

  return name === ""
    ? formatPeriodDates(period.startDate, period.endDate)
    : name;
};
