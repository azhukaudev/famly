import { fc, test } from "@fast-check/vitest";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { amount, currency } from "#/testing/arbitraries.ts";

import {
  CURRENCY_CODES,
  amountError,
  cleanAmountInput,
  currencyDigits,
  currencyOptions,
  dateError,
  formatAmount,
  formatDate,
  formatMoney,
  formatShortDate,
  isCurrencyCode,
  parseAmount,
  toAmountInput,
  today,
} from "./money.ts";

describe(currencyDigits, () => {
  it("uses ISO 4217 minor units, not the runtime's locale data", () => {
    expect(currencyDigits("EUR")).toBe(2);
    expect(currencyDigits("JPY")).toBe(0);
    expect(currencyDigits("KWD")).toBe(3);
  });

  it.each([
    ["RSD", 2],
    ["HUF", 2],
    ["IDR", 2],
    ["COP", 2],
    ["PKR", 2],
    ["AFN", 2],
    ["ALL", 2],
    ["IRR", 2],
    ["LAK", 2],
    ["IQD", 3],
  ])("gives %s %i decimals, where some runtimes say 0", (code, digits) => {
    expect(currencyDigits(code)).toBe(digits);
  });
});

const typeKeys = (text: string) => {
  let value = "";

  for (const key of text) {
    value = cleanAmountInput(value + key);
  }

  return value;
};

describe(cleanAmountInput, () => {
  it("keeps what is typed, because only the whole amount tells what a comma means", () => {
    for (const text of [
      "12.",
      ".5",
      "12,5",
      "1,",
      "1,234",
      "1,234.56",
      "1.234,56",
      "12.345",
    ]) {
      expect(typeKeys(text)).toBe(text);
    }
  });

  it("drops what isn't part of a number", () => {
    expect(cleanAmountInput("12.5x")).toBe("12.5");
    expect(cleanAmountInput("1 234,56")).toBe("1234,56");
    expect(cleanAmountInput("€1,234.56")).toBe("1,234.56");
  });

  it("drops a currency symbol with a dot in it", () => {
    expect(cleanAmountInput("Cg. 12.50")).toBe("12.50");
    expect(cleanAmountInput("L. 12.50")).toBe("12.50");
    expect(cleanAmountInput("12.50 L.")).toBe("12.50");
  });
});

describe(dateError, () => {
  it("asks for a date only when there is none", () => {
    expect(dateError("")).toBe("Pick a date");
    expect(dateError("2027-01-31")).toBeUndefined();
  });

  it.each([
    "0026-01-12",
    "1999-12-31",
    "2100-01-01",
    "9999-12-31",
    "20261-01-30",
    "12026-01-30",
  ])("asks for another year than the one of %s", (date) => {
    expect(dateError(date)).toBe("Pick a year from 2000 to 2099");
  });

  it.each(["2000-01-01", "2099-12-31"])("takes %s", (date) => {
    expect(dateError(date)).toBeUndefined();
  });
});

describe(amountError, () => {
  it.each(["", ".", "0", "0.00"])(
    "asks for an amount above 0 for '%s'",
    (text) => {
      expect(amountError(text, "EUR")).toBe("Enter an amount above 0");
    }
  );

  it("is happy with the smallest amount", () => {
    expect(amountError("0.01", "EUR")).toBeUndefined();
  });

  it("asks which amount is meant when there are two", () => {
    expect(amountError("1,234", "EUR")).toBe("Enter 1234 or 1.23");
    expect(amountError("12.505", "EUR")).toBe("Enter 12505 or 12.50");
    expect(amountError("1,234", "KWD")).toBe("Enter 1234 or 1.234");
    expect(amountError(" 1,234 ", "KWD")).toBe("Enter 1234 or 1.234");
  });

  it("shows how to write an amount it can't read", () => {
    expect(amountError("12.3456", "EUR")).toBe("Enter an amount like 1234.56");
    expect(amountError("1234,567", "EUR")).toBe("Enter an amount like 1234.56");
    expect(amountError("1,234.5678", "KWD")).toBe(
      "Enter an amount like 1234.567"
    );
    expect(amountError("12.5", "JPY")).toBe("Enter an amount like 1234");
  });
});

describe(parseAmount, () => {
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

  it.each([
    ["1,234", "EUR"],
    ["1.234", "EUR"],
    ["12,505", "EUR"],
    ["123.456", "EUR"],
    ["1,234", "KWD"],
    [" 1,234 ", "KWD"],
  ])("doesn't guess what '%s' means in %s", (text, code) => {
    expect(parseAmount(text, code)).toBeNull();
  });

  it("knows what a separator means when only one meaning is possible", () => {
    expect(parseAmount("1.234", "KWD")).toBe(1234);
    expect(parseAmount("0,500", "KWD")).toBe(500);
    expect(parseAmount("1,234", "JPY")).toBe(1234);
    expect(parseAmount("1,234,567", "EUR")).toBe(123_456_700);
  });

  it.each([
    ["", "EUR"],
    [".", "EUR"],
    ["0", "EUR"],
    ["0.00", "EUR"],
    ["-5", "EUR"],
    ["1e3", "EUR"],
    ["12.345", "EUR"],
    ["abc", "EUR"],
    ["12.5", "JPY"],
    ["x1,234.56", "EUR"],
    ["1,234.56x", "EUR"],
    ["1234,567", "JPY"],
  ])("rejects '%s' in %s, which is no positive amount", (text, code) => {
    expect(parseAmount(text, code)).toBeNull();
  });

  it("rejects amounts too big to store exactly", () => {
    expect(parseAmount("9007199254740992", "JPY")).toBeNull();
  });
});

describe("round trip", () => {
  it("reopening a saved amount gives the same amount", () => {
    for (const code of ["JPY", "EUR", "RSD", "HUF", "KWD"]) {
      for (const value of [1, 1250, 1_234_567, 1_000_000_000_000]) {
        expect(
          parseAmount(toAmountInput(value, code), code),
          `${code} ${value}`
        ).toBe(value);
      }
    }
  });

  it.each(["JPY", "EUR", "RSD", "KWD"])(
    "shows exactly the decimals of %s",
    (code) => {
      const [, decimals = ""] = formatMoney(1_234_567, code).split(".");

      expect(decimals).toHaveLength(currencyDigits(code));
    }
  );
});

describe(formatMoney, () => {
  it("formats minor units", () => {
    expect(formatMoney(123_456, "RSD")).toContain("1,234.56");
    expect(formatMoney(1250, "EUR")).toBe("€12.50");
    expect(formatMoney(1500, "JPY")).toBe("¥1,500");
  });
});

describe(formatAmount, () => {
  it("formats the number without the currency", () => {
    expect(formatAmount(54_545_400, "RSD")).toBe("545,454.00");
    expect(formatAmount(-500, "EUR")).toBe("-5.00");
    expect(formatAmount(1500, "JPY")).toBe("1,500");
    expect(formatAmount(1_234_567, "KWD")).toBe("1,234.567");
  });
});

describe(formatDate, () => {
  it("is the month, day and year, whatever the time zone", () => {
    expect(formatDate("2026-12-19")).toBe("Dec 19, 2026");
    expect(formatDate("2027-01-01")).toBe("Jan 1, 2027");
  });
});

describe(today, () => {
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

describe(formatShortDate, () => {
  it("is the month and day, whatever the time zone", () => {
    expect(formatShortDate("2027-01-08")).toBe("Jan 8");
    expect(formatShortDate("2026-12-31")).toBe("Dec 31");
  });
});

describe("currencies", () => {
  it("is a fixed list, so server and browser agree", () => {
    expect(isCurrencyCode("RSD")).toBeTruthy();
    expect(isCurrencyCode("EUR")).toBeTruthy();
    expect(isCurrencyCode("XDR")).toBeFalsy();
    expect(isCurrencyCode("eur")).toBeFalsy();
    expect(new Set(CURRENCY_CODES).size).toBe(CURRENCY_CODES.length);
  });

  it("offers every listed code in the picker", () => {
    expect(currencyOptions().map((option) => option.code)).toStrictEqual([
      ...CURRENCY_CODES,
    ]);
  });

  it("shows a currency's code and name", () => {
    expect(
      currencyOptions().find((option) => option.code === "EUR")?.label
    ).toBe("EUR · Euro");
  });
});

describe("any amount in any currency", () => {
  test.prop([amount(), currency()])(
    "survives being shown in an input and read back",
    (value, code) => {
      expect(parseAmount(toAmountInput(value, code), code)).toBe(value);
    }
  );

  test.prop([amount(), currency()])(
    "survives being typed the way the page shows it",
    (value, code) => {
      expect(parseAmount(typeKeys(formatAmount(value, code)), code)).toBe(
        value
      );
    }
  );

  test.prop([amount(), currency()])(
    "survives being copied from the page and pasted",
    (value, code) => {
      expect(
        parseAmount(cleanAmountInput(formatMoney(value, code)), code)
      ).toBe(value);
      expect(parseAmount(formatAmount(value, code), code)).toBe(value);
    }
  );
});

const typed = () =>
  fc.oneof(
    fc.string(),
    fc.string({
      unit: fc.constantFrom(..."0123456789.,".split("")),
      maxLength: 12,
    })
  );

describe("any typed text", () => {
  test.prop([typed(), currency()])(
    "is a positive whole number of minor units or nothing",
    (text, code) => {
      const value = parseAmount(text, code);

      expect(
        value === null || (Number.isSafeInteger(value) && value > 0)
      ).toBeTruthy();
    }
  );

  test.prop([typed()])("is clean after cleaning it once", (text) => {
    const once = cleanAmountInput(text);

    expect(cleanAmountInput(once)).toBe(once);
  });

  test.prop([typed(), currency()])(
    "means the same amount after cleaning",
    (text, code) => {
      const value = parseAmount(text, code);
      fc.pre(value !== null);

      expect(parseAmount(cleanAmountInput(text), code)).toBe(value);
    }
  );
});
