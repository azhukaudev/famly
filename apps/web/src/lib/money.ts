const LOCALE = "en";

/**
 * Currencies a household can pick: ISO 4217 codes in current use. Fixed here, like the decimals below,
 * because Intl's lists differ between browsers and the server.
 */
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

export const isCurrencyCode = (code: string) => CURRENCY_SET.has(code);

const MINOR_UNITS: ReadonlyMap<string, number> = new Map(
  Object.entries({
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
  })
);

/** Number of decimal places the currency uses (2 for EUR, 0 for JPY). */
export const currencyDigits = (currency: string) =>
  MINOR_UNITS.get(currency) ?? 2;

const formatters = new Map<string, Intl.NumberFormat>();

const numberFormat = (currency: string, withSymbol: boolean) => {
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
};

/** Formats an amount stored in minor units, e.g. 1250 EUR -> "€12.50". */
export const formatMoney = (amount: number, currency: string) =>
  numberFormat(currency, true).format(amount / 10 ** currencyDigits(currency));

/** Formats an amount stored in minor units without the currency, e.g. 1250 EUR -> "12.50". */
export const formatAmount = (amount: number, currency: string) =>
  numberFormat(currency, false).format(amount / 10 ** currencyDigits(currency));

/** Turns a minor-unit amount into the text shown in an input, e.g. 1250 -> "12.50". */
export const toAmountInput = (amount: number, currency: string) => {
  const digits = currencyDigits(currency);

  return (amount / 10 ** digits).toFixed(digits);
};

const twoMeanings = (text: string, digits: number) => {
  const match =
    /^(?<head>[1-9]\d{0,2})(?<separator>[.,])(?<group>\d{3})$/u.exec(text);

  if (
    !match ||
    digits === 0 ||
    (digits === 3 && match.groups?.separator === ".")
  ) {
    return null;
  }

  const { head = "", group = "" } = match.groups ?? {};

  return [head + group, `${head}.${group.slice(0, digits)}`];
};

const removeGrouping = (text: string, digits: number) => {
  const match =
    /^(?<head>\d{1,3})(?<separator>[.,])(?<rest>\d{3}(?:\k<separator>\d{3})*)(?:(?!\k<separator>)[.,](?<fraction>\d*))?$/u.exec(
      text
    );

  if (!match) {
    return text;
  }

  const { head = "", separator = "", rest = "", fraction } = match.groups ?? {};
  const whole = head + rest.replaceAll(separator, "");

  if (fraction !== undefined) {
    return `${whole}.${fraction}`;
  }

  return rest.includes(separator) || digits === 0 ? whole : text;
};

/**
 * Drops what can't be part of an amount, as it is typed or pasted: "€1,234.56" -> "1,234.56".
 * Separators stay as they are: after "1," nobody can tell yet what the comma means.
 */
export const cleanAmountInput = (input: string) =>
  input.replaceAll(/(?<!\p{L})\p{L}+\.|[^\d.,]/gu, "");

/**
 * Parses what a person typed ("12.5", "12,50", "1,234.56") into minor units.
 * Returns null when the text isn't a positive amount with at most the currency's decimals, or
 * can mean two amounts.
 */
export const parseAmount = (input: string, currency: string) => {
  const digits = currencyDigits(currency);

  if (twoMeanings(input.trim(), digits)) {
    return null;
  }

  const text = removeGrouping(input.trim(), digits).replace(",", ".");

  const pattern =
    digits > 0
      ? new RegExp(`^(?:\\d+\\.?\\d{0,${digits}}|\\.\\d{1,${digits}})$`, "u")
      : /^\d+$/u;

  if (!pattern.test(text)) {
    return null;
  }

  const [whole, fraction = ""] = text.split(".");

  const minor =
    Number(whole) * 10 ** digits + Number(fraction.padEnd(digits, "0") || 0);

  return Number.isSafeInteger(minor) && minor > 0 ? minor : null;
};

const explainAmount = (input: string, currency: string, missing: string) => {
  if (!/[1-9]/u.test(input)) {
    return missing;
  }

  const digits = currencyDigits(currency);
  const meanings = twoMeanings(input.trim(), digits);

  if (meanings) {
    return `Enter ${meanings.join(" or ")}`;
  }

  const example = digits === 0 ? "1234" : `1234.${"567".slice(0, digits)}`;

  return `Enter an amount like ${example}`;
};

/**
 * What to tell a person whose typed amount can't be saved, or undefined when it can.
 * `missing` is for when there is no amount, or only zero.
 */
export const amountError = (
  input: string,
  currency: string,
  missing = "Enter an amount above 0"
) =>
  parseAmount(input, currency) === null
    ? explainAmount(input, currency, missing)
    : undefined;

const currencyNames = new Intl.DisplayNames([LOCALE], { type: "currency" });

export const currencyOptions = () =>
  CURRENCY_CODES.map((code) => ({
    code,
    label: `${code} · ${currencyNames.of(code) ?? code}`,
  }));

const dateFormat = new Intl.DateTimeFormat(LOCALE, {
  dateStyle: "medium",
  timeZone: "UTC",
});

export const formatDate = (date: string) =>
  dateFormat.format(new Date(`${date}T00:00:00Z`));

const shortDateFormat = new Intl.DateTimeFormat(LOCALE, {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

/** "2027-01-08" -> "Jan 8", independent of the viewer's time zone. */
export const formatShortDate = (date: string) =>
  shortDateFormat.format(new Date(`${date}T00:00:00Z`));

/** What to tell a person about a date they can't use, or undefined when they can. */
export const dateError = (date: string) => {
  if (date === "") {
    return "Pick a date";
  }

  return /^20\d{2}-/u.test(date) ? undefined : "Pick a year from 2000 to 2099";
};

/** Today's date in the viewer's own time zone, as "YYYY-MM-DD". */
export const today = () => new Date().toLocaleDateString("en-CA");
