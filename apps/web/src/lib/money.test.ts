import { fc, test } from "@fast-check/vitest";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { amount, currency } from "#/test/arbitraries.ts";
import {
  CURRENCY_CODES,
  amountError,
  cleanAmountInput,
  currencyDigits,
  currencyOptions,
  formatAmount,
  formatDate,
  formatMoney,
  formatShortDate,
  isCurrencyCode,
  parseAmount,
  toAmountInput,
  today,
} from "./money.ts";

describe("currencyDigits", () => {
  it("uses ISO 4217 minor units, not the runtime's locale data", () => {
    expect(currencyDigits("EUR")).toBe(2);
    expect(currencyDigits("JPY")).toBe(0);
    expect(currencyDigits("KWD")).toBe(3);
  });

  it("gives 2 decimals where some runtimes' locale data says 0", () => {
    for (const code of ["RSD", "HUF", "IDR", "COP", "PKR", "AFN", "ALL", "IRR", "LAK"]) {
      expect(currencyDigits(code), code).toBe(2);
    }
    expect(currencyDigits("IQD")).toBe(3);
  });
});

describe("cleanAmountInput", () => {
  it("keeps decimals for RSD", () => {
    expect(cleanAmountInput("12.5", "RSD")).toBe("12.5");
    expect(cleanAmountInput("12,55", "RSD")).toBe("12.55");
  });

  it("keeps partial amounts while typing", () => {
    expect(cleanAmountInput("12.", "RSD")).toBe("12.");
    expect(cleanAmountInput(".5", "RSD")).toBe(".5");
    expect(cleanAmountInput("12.5,", "RSD")).toBe("12.5");
  });

  it("cuts extra decimals", () => {
    expect(cleanAmountInput("12.345", "RSD")).toBe("12.34");
    expect(cleanAmountInput("1.2345", "KWD")).toBe("1.234");
    expect(cleanAmountInput("12.5", "JPY")).toBe("12");
  });

  it("drops thousands separators from pasted amounts", () => {
    expect(cleanAmountInput("1,234.56", "EUR")).toBe("1234.56");
    expect(cleanAmountInput("1.234,56", "EUR")).toBe("1234.56");
    expect(cleanAmountInput("1,234,567", "EUR")).toBe("1234567");
    expect(cleanAmountInput("1.234.567,8", "EUR")).toBe("1234567.8");
    expect(cleanAmountInput("1 234,56", "EUR")).toBe("1234.56");
    expect(cleanAmountInput("€1,234.56", "EUR")).toBe("1234.56");
    expect(cleanAmountInput("1,234", "JPY")).toBe("1234");
  });

  it("drops a currency symbol with a dot in it", () => {
    expect(cleanAmountInput("Cg. 12.50", "XCG")).toBe("12.50");
  });
});

describe("amountError", () => {
  it("asks for an amount above 0 only when there is none", () => {
    expect(amountError("", "EUR")).toBe("Enter an amount above 0");
    expect(amountError("0", "EUR")).toBe("Enter an amount above 0");
    expect(amountError("0.01", "EUR")).toBeUndefined();
  });
});

describe("parseAmount", () => {
  it("parses into minor units", () => {
    expect(parseAmount("12.5", "RSD")).toBe(1250);
    expect(parseAmount("12.", "RSD")).toBe(1200);
    expect(parseAmount(".5", "RSD")).toBe(50);
    expect(parseAmount(" 12 ", "RSD")).toBe(1200);
    expect(parseAmount("0.001", "KWD")).toBe(1);
  });

  it("reads a comma as the decimal point", () => {
    expect(parseAmount("12,5", "EUR")).toBe(1250);
    expect(parseAmount("12,50", "EUR")).toBe(1250);
  });

  it("reads pasted amounts with thousands separators", () => {
    expect(parseAmount("1,234.56", "EUR")).toBe(123_456);
    expect(parseAmount("1.234,56", "EUR")).toBe(123_456);
    expect(parseAmount("12,345.67", "EUR")).toBe(1_234_567);
  });

  it("rejects what isn't a positive amount", () => {
    for (const text of ["", ".", "0", "0.00", "-5", "1e3", "12.345", "abc"]) {
      expect(parseAmount(text, "EUR"), text).toBeNull();
    }
    expect(parseAmount("12.5", "JPY")).toBeNull();
  });

  it("rejects a grouped amount with anything around it", () => {
    for (const text of ["x1,234.56", "1,234.56x"]) {
      expect(parseAmount(text, "EUR"), text).toBeNull();
    }
    expect(parseAmount("1234,567", "JPY")).toBeNull();
  });

  it("rejects amounts too big to store exactly", () => {
    expect(parseAmount("9007199254740992", "JPY")).toBeNull();
  });
});

describe("round trip", () => {
  it("reopening a saved amount gives the same amount", () => {
    for (const code of ["JPY", "EUR", "RSD", "HUF", "KWD"]) {
      for (const amount of [1, 1250, 1_234_567, 1_000_000_000_000]) {
        expect(parseAmount(toAmountInput(amount, code), code), `${code} ${amount}`).toBe(amount);
      }
    }
  });

  it("shows exactly the currency's decimals", () => {
    for (const code of ["JPY", "EUR", "RSD", "KWD"]) {
      const shown = formatMoney(1_234_567, code);
      const decimals = /\.(\d+)/.exec(shown)?.[1]?.length ?? 0;
      expect(decimals, shown).toBe(currencyDigits(code));
    }
  });
});

describe("formatMoney", () => {
  it("formats minor units", () => {
    expect(formatMoney(123_456, "RSD")).toContain("1,234.56");
    expect(formatMoney(1250, "EUR")).toBe("€12.50");
    expect(formatMoney(1500, "JPY")).toBe("¥1,500");
  });
});

describe("formatAmount", () => {
  it("formats the number without the currency", () => {
    expect(formatAmount(54_545_400, "RSD")).toBe("545,454.00");
    expect(formatAmount(-500, "EUR")).toBe("-5.00");
    expect(formatAmount(1500, "JPY")).toBe("1,500");
    expect(formatAmount(1_234_567, "KWD")).toBe("1,234.567");
  });
});

describe("formatDate", () => {
  it("is the month, day and year, whatever the time zone", () => {
    expect(formatDate("2026-12-19")).toBe("Dec 19, 2026");
    expect(formatDate("2027-01-01")).toBe("Jan 1, 2027");
  });
});

describe("today", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("is the viewer's own date, late in the evening and early in the morning", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 0, 5, 23, 59));
    expect(today()).toBe("2026-01-05");
    vi.setSystemTime(new Date(2026, 0, 6, 0, 1));
    expect(today()).toBe("2026-01-06");
  });
});

describe("formatShortDate", () => {
  it("is the month and day, whatever the time zone", () => {
    expect(formatShortDate("2027-01-08")).toBe("Jan 8");
    expect(formatShortDate("2026-12-31")).toBe("Dec 31");
  });
});

describe("currencies", () => {
  it("is a fixed list, so server and browser agree", () => {
    expect(isCurrencyCode("RSD")).toBe(true);
    expect(isCurrencyCode("EUR")).toBe(true);
    expect(isCurrencyCode("XDR")).toBe(false);
    expect(isCurrencyCode("eur")).toBe(false);
    expect(new Set(CURRENCY_CODES).size).toBe(CURRENCY_CODES.length);
  });

  it("offers every listed code in the picker", () => {
    expect(currencyOptions().map((option) => option.code)).toEqual([...CURRENCY_CODES]);
  });

  it("shows a currency's code and name", () => {
    expect(currencyOptions().find((option) => option.code === "EUR")?.label).toBe("EUR · Euro");
  });
});

describe("any amount in any currency", () => {
  test.prop([amount(), currency()])(
    "survives being shown in an input and read back",
    (value, code) => {
      expect(parseAmount(toAmountInput(value, code), code)).toBe(value);
    },
  );

  test.prop([amount(), currency()])(
    "survives being copied from the page and pasted",
    (value, code) => {
      expect(parseAmount(cleanAmountInput(formatMoney(value, code), code), code)).toBe(value);
      expect(parseAmount(formatAmount(value, code), code)).toBe(value);
    },
  );
});

/** Mostly digits and separators, so many are close to real amounts. */
const typed = () =>
  fc.oneof(
    fc.string(),
    fc.string({ unit: fc.constantFrom(..."0123456789.,".split("")), maxLength: 12 }),
  );

describe("any typed text", () => {
  test.prop([typed(), currency()])(
    "is a positive whole number of minor units or nothing",
    (text, code) => {
      const value = parseAmount(text, code);
      expect(value === null || (Number.isSafeInteger(value) && value > 0)).toBe(true);
    },
  );

  test.prop([typed(), currency()])("is clean after cleaning it once", (text, code) => {
    const once = cleanAmountInput(text, code);
    expect(cleanAmountInput(once, code)).toBe(once);
  });

  test.prop([typed(), currency()])("means the same amount after cleaning", (text, code) => {
    const value = parseAmount(text, code);
    fc.pre(value !== null);
    expect(parseAmount(cleanAmountInput(text, code), code)).toBe(value);
  });
});
