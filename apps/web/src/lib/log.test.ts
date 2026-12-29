import { DrizzleQueryError } from "drizzle-orm";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";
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

const failedQuery = () =>
  new DrizzleQueryError(
    'insert into "transaction" ("amount", "note") values (?, ?)',
    [1234, "Therapy\nwith Dr. Smith"],
    new Error("D1_ERROR: CHECK constraint failed: transaction_amount_positive")
  );

describe(log, () => {
  beforeEach(() => {
    vi.spyOn(console, "warn");
    vi.spyOn(console, "error");
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("says what failed, where and why, without what people typed", () => {
    log("error", "A server function failed", failedQuery());

    const text = String(vi.mocked(console.error).mock.lastCall?.[0]);

    expect(text).not.toMatch(/1234|Therapy|Smith|params/u);

    const { message, error } = entry.parse(JSON.parse(text));

    expect(message).toBe("A server function failed");
    expect(error.message).toBe(
      'Failed query: insert into "transaction" ("amount", "note") values (?, ?)'
    );
    expect(error.stack).toMatch(/Failed query: insert[^]*log\.test\.ts/u);
    expect(error.cause?.message).toBe(
      "D1_ERROR: CHECK constraint failed: transaction_amount_positive"
    );
  });

  it("also cleans a cause and a message", () => {
    log("error", "Wrapped", new Error("Outer", { cause: failedQuery() }));
    log("error", failedQuery().message);

    expect(console.error).toHaveBeenCalledTimes(2);

    for (const [text] of vi.mocked(console.error).mock.calls) {
      expect(text).toContain("Failed query");
      expect(text).not.toMatch(/1234|Therapy|Smith|params/u);
    }
  });

  it("names only the type of a value that is not an error", () => {
    log("error", "Odd", { email: "ann@example.com" });

    expect(console.error).toHaveBeenCalledWith(
      '{"message":"Odd","error":"Not an error: [object Object]"}'
    );
  });

  it("warns as a warning, with no error if there is none", () => {
    log("warn", "Better Auth: Invalid password");

    expect(console.warn).toHaveBeenCalledWith(
      '{"message":"Better Auth: Invalid password"}'
    );
    expect(console.error).not.toHaveBeenCalled();
  });
});
