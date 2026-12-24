/// <reference types="node" />
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  // Not *.test.ts, which Vitest picks up.
  testMatch: "**/*.e2e.ts",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  // Text only: the HTML report starts a server on failure and never exits.
  reporter: "list",
  use: {
    ...devices["Desktop Chrome"],
    // The server's today is the UTC date, so the browser's has to match.
    timezoneId: "UTC",
    // Say what is stuck soon, instead of waiting out the whole test.
    actionTimeout: 5000,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
});
