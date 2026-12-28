import { DrizzleQueryError } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { z } from "zod";

import { log } from "./log.ts";

const entry = z.object({
  message: z.string(),
  error: z.object({
    name: z.string(),
    message: z.string(),
    stack: z.string(),
    cause: z.object({ message: z.string() }).optional(),
  }),
});

const written = { warn: vi.fn<(text: string) => void>(), error: vi.fn<(text: string) => void>() };

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(written.warn);
  vi.spyOn(console, "error").mockImplementation(written.error);
});

afterEach(() => {
  vi.restoreAllMocks();
  written.warn.mockReset();
  written.error.mockReset();
});

function failedQuery() {
  return new DrizzleQueryError(
    'insert into "spend" ("amount", "note") values (?, ?)',
    [1234, "Therapy\nwith Dr. Smith"],
    new Error("D1_ERROR: CHECK constraint failed: spend_amount_positive"),
  );
}

describe("log", () => {
  it("says what failed, where and why, without what people typed", () => {
    log("error", "A server function failed", failedQuery());

    const text = written.error.mock.lastCall?.[0] ?? "";
    expect(text).not.toMatch(/1234|Therapy|Smith|params/);
    const { message, error } = entry.parse(JSON.parse(text));
    expect(message).toBe("A server function failed");
    expect(error.message).toBe(
      'Failed query: insert into "spend" ("amount", "note") values (?, ?)',
    );
    expect(error.stack).toMatch(/Failed query: insert[^]*log\.test\.ts/);
    expect(error.cause?.message).toBe("D1_ERROR: CHECK constraint failed: spend_amount_positive");
  });

  it("also cleans a cause and a message", () => {
    log("error", "Wrapped", new Error("Outer", { cause: failedQuery() }));
    log("error", failedQuery().message);

    expect(written.error).toHaveBeenCalledTimes(2);
    for (const [text] of written.error.mock.calls) {
      expect(text).toContain("Failed query");
      expect(text).not.toMatch(/1234|Therapy|Smith|params/);
    }
  });

  it("names only the type of a value that is not an error", () => {
    log("error", "Odd", { email: "ann@example.com" });
    expect(written.error).toHaveBeenCalledWith('{"message":"Odd","error":"Not an error: object"}');
  });

  it("warns as a warning, with no error if there is none", () => {
    log("warn", "Better Auth: Invalid password");
    expect(written.warn).toHaveBeenCalledWith('{"message":"Better Auth: Invalid password"}');
    expect(written.error).not.toHaveBeenCalled();
  });
});
