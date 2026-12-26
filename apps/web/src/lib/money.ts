// A fixed locale keeps server and browser output identical (no hydration mismatch).
const LOCALE = "en";

// Currencies a family can pick: ISO 4217 codes in current use. Fixed here, like the decimals
// below, because Intl's lists differ between browsers and the server.
// oxfmt-ignore
export const CURRENCY_CODES = [
  "AED", "AFN", "ALL", "AMD", "AOA", "ARS", "AUD", "AWG", "AZN", "BAM", "BBD", "BDT", "BHD",
  "BIF", "BMD", "BND", "BOB", "BRL", "BSD", "BTN", "BWP", "BYN", "BZD", "CAD", "CDF", "CHF",
  "CLP", "CNY", "COP", "CRC", "CUP", "CVE", "CZK", "DJF", "DKK", "DOP", "DZD", "EGP", "ERN",
  "ETB", "EUR", "FJD", "FKP", "GBP", "GEL", "GHS", "GIP", "GMD", "GNF", "GTQ", "GYD", "HKD",
  "HNL", "HTG", "HUF", "IDR", "ILS", "INR", "IQD", "IRR", "ISK", "JMD", "JOD", "JPY", "KES",
  "KGS", "KHR", "KMF", "KPW", "KRW", "KWD", "KYD", "KZT", "LAK", "LBP", "LKR", "LRD", "LSL",
  "LYD", "MAD", "MDL", "MGA", "MKD", "MMK", "MNT", "MOP", "MRU", "MUR", "MVR", "MWK", "MXN",
  "MYR", "MZN", "NAD", "NGN", "NIO", "NOK", "NPR", "NZD", "OMR", "PAB", "PEN", "PGK", "PHP",
  "PKR", "PLN", "PYG", "QAR", "RON", "RSD", "RUB", "RWF", "SAR", "SBD", "SCR", "SDG", "SEK",
  "SGD", "SHP", "SLE", "SOS", "SRD", "SSP", "STN", "SVC", "SYP", "SZL", "THB", "TJS", "TMT",
  "TND", "TOP", "TRY", "TTD", "TWD", "TZS", "UAH", "UGX", "USD", "UYU", "UZS", "VES", "VND",
  "VUV", "WST", "XAF", "XCD", "XCG", "XOF", "XPF", "YER", "ZAR", "ZMW", "ZWG",
] as const;

const CURRENCY_SET: ReadonlySet<string> = new Set(CURRENCY_CODES);

export function isCurrencyCode(code: string): boolean {
  return CURRENCY_SET.has(code);
}

// ISO 4217 minor units for currencies that don't use 2. Not read from Intl: its locale data
// differs between browsers and the server (some browsers give RSD 0 decimals).
const MINOR_UNITS: Readonly<Record<string, number>> = {
  BIF: 0,
  CLP: 0,
  DJF: 0,
  GNF: 0,
  ISK: 0,
  JPY: 0,
  KMF: 0,
  KRW: 0,
  PYG: 0,
  RWF: 0,
  UGX: 0,
  VND: 0,
  VUV: 0,
  XAF: 0,
  XOF: 0,
  XPF: 0,
  BHD: 3,
  IQD: 3,
  JOD: 3,
  KWD: 3,
  LYD: 3,
  OMR: 3,
  TND: 3,
};

/** Number of decimal places the currency uses (2 for EUR, 0 for JPY). */
export function currencyDigits(currency: string): number {
  return MINOR_UNITS[currency] ?? 2;
}

// Building an Intl formatter is slow, so each one is made once and reused.
const formatters = new Map<string, Intl.NumberFormat>();

function numberFormat(currency: string, withSymbol: boolean): Intl.NumberFormat {
  const key = `${currency}:${withSymbol}`;
  let format = formatters.get(key);
  if (!format) {
    const digits = currencyDigits(currency);
    format = new Intl.NumberFormat(LOCALE, {
      ...(withSymbol && { style: "currency", currency }),
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
    formatters.set(key, format);
  }
  return format;
}

/** Formats an amount stored in minor units, e.g. 1250 EUR -> "€12.50". */
export function formatMoney(amount: number, currency: string): string {
  return numberFormat(currency, true).format(amount / 10 ** currencyDigits(currency));
}

/** Formats an amount stored in minor units without the currency, e.g. 1250 EUR -> "12.50". */
export function formatAmount(amount: number, currency: string): string {
  return numberFormat(currency, false).format(amount / 10 ** currencyDigits(currency));
}

/** Turns a minor-unit amount into the text shown in an input, e.g. 1250 -> "12.50". */
export function toAmountInput(amount: number, currency: string): string {
  const digits = currencyDigits(currency);
  return (amount / 10 ** digits).toFixed(digits);
}

/**
 * Both amounts that a text like "1,234" can mean, or null when there is only one. In a currency
 * with three decimals only the comma is unclear: the app writes "1.234" there itself.
 */
function twoMeanings(text: string, digits: number): [string, string] | null {
  const match = /^([1-9]\d{0,2})([.,])(\d{3})$/.exec(text);
  if (!match || digits === 0 || (digits === 3 && match[2] === ".")) {
    return null;
  }
  const [, head = "", , group = ""] = match;
  return [head + group, `${head}.${group.slice(0, digits)}`];
}

/**
 * Removes thousands separators: "1,234.56" and "1.234,56" -> "1234.56".
 * A lone separator ("12,5") stays a decimal point, unless the currency has no decimals.
 */
function removeGrouping(text: string, digits: number): string {
  // The decimal separator, if any, must differ from the grouping one.
  const match = /^(\d{1,3})([.,])(\d{3}(?:\2\d{3})*)(?:(?!\2)[.,](\d*))?$/.exec(text);
  if (!match) {
    return text;
  }
  const [, head = "", group = "", groups = "", fraction] = match;
  const whole = head + groups.replaceAll(group, "");
  if (fraction !== undefined) {
    return `${whole}.${fraction}`;
  }
  return groups.includes(group) || digits === 0 ? whole : text;
}

/**
 * Drops what can't be part of an amount, as it is typed or pasted: "€1,234.56" -> "1,234.56".
 * Separators stay as they are: after "1," nobody can tell yet what the comma means.
 */
export function cleanAmountInput(input: string): string {
  // A symbol's own dot goes with it: "Cg. 12.50" -> "12.50".
  return input.replaceAll(/\p{L}+\.|[^\d.,]/gu, "");
}

/**
 * Parses what a person typed ("12.5", "12,50", "1,234.56") into minor units.
 * Returns null when the text isn't a positive amount with at most the currency's decimals, or
 * can mean two amounts.
 */
export function parseAmount(input: string, currency: string): number | null {
  const digits = currencyDigits(currency);
  if (twoMeanings(input.trim(), digits)) {
    return null;
  }
  const text = removeGrouping(input.trim(), digits).replace(",", ".");
  // Allows "12", "12.5", "12." and ".5".
  const pattern =
    digits > 0 ? new RegExp(`^(\\d+\\.?\\d{0,${digits}}|\\.\\d{1,${digits}})$`) : /^\d+$/;
  if (!pattern.test(text)) {
    return null;
  }
  const [whole, fraction = ""] = text.split(".");
  const minor = Number(whole) * 10 ** digits + Number(fraction.padEnd(digits, "0") || 0);
  return Number.isSafeInteger(minor) && minor > 0 ? minor : null;
}

/**
 * What to tell a person whose typed amount can't be saved, or undefined when it can.
 * `missing` is for when there is no amount, or only zero.
 */
export function amountError(input: string, currency: string, missing = "Enter an amount above 0") {
  if (parseAmount(input, currency) !== null) {
    return undefined;
  }
  if (!/[1-9]/.test(input)) {
    return missing;
  }
  const digits = currencyDigits(currency);
  const meanings = twoMeanings(input.trim(), digits);
  return meanings
    ? `Enter ${meanings.join(" or ")}`
    : `Enter an amount like ${digits === 0 ? "1234" : `1234.${"567".slice(0, digits)}`}`;
}

const currencyNames = new Intl.DisplayNames([LOCALE], { type: "currency" });

export function currencyOptions(): Array<{ code: string; label: string }> {
  return CURRENCY_CODES.map((code) => ({
    code,
    label: `${code} · ${currencyNames.of(code) ?? code}`,
  }));
}

/** "2026-12-19" -> "Dec 19, 2026", independent of the viewer's time zone. */
const dateFormat = new Intl.DateTimeFormat(LOCALE, { dateStyle: "medium", timeZone: "UTC" });

export function formatDate(date: string): string {
  return dateFormat.format(new Date(`${date}T00:00:00Z`));
}

const shortDateFormat = new Intl.DateTimeFormat(LOCALE, {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

/** "2027-01-08" -> "Jan 8", independent of the viewer's time zone. */
export function formatShortDate(date: string): string {
  return shortDateFormat.format(new Date(`${date}T00:00:00Z`));
}

/** Today's date in the viewer's own time zone, as "YYYY-MM-DD". */
export function today(): string {
  return new Date().toLocaleDateString("en-CA");
}
