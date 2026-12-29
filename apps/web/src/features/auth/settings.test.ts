import { describe, expect, it } from "vite-plus/test";

import { authSettings } from "./settings.ts";

const BETTER_AUTH_SECRET = "x".repeat(32);

const accepts = (settings: Record<string, string>) =>
  authSettings.safeParse(settings).success;

describe("auth settings", () => {
  it.each(["https://famly.example.com", "http://localhost:3000"])(
    "accept %s with a long secret",
    (url) => {
      expect(
        accepts({ BETTER_AUTH_SECRET, BETTER_AUTH_URL: url })
      ).toBeTruthy();
    }
  );

  it.each([
    "",
    "famly.example.com",
    "http://famly.example.com",
    "http://localhost.example.com",
    "http://famly.localhost",
  ])("refuse '%s' as the address", (url) => {
    expect(accepts({ BETTER_AUTH_SECRET, BETTER_AUTH_URL: url })).toBeFalsy();
  });

  it("refuse a missing or short secret, and don't repeat it", () => {
    const BETTER_AUTH_URL = "https://famly.example.com";

    expect(accepts({ BETTER_AUTH_URL })).toBeFalsy();

    const short = authSettings.safeParse({
      BETTER_AUTH_URL,
      BETTER_AUTH_SECRET: "short-secret",
    });

    expect(short.success).toBeFalsy();
    expect(short.error?.message).not.toContain("short-secret");
  });
});
