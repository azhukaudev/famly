/// <reference types="node" />
import { defineConfig, devices } from "@playwright/test";

import { SERVER_TIME_ZONE } from "./e2e/server-time-zone.ts";

export default defineConfig({
  testDir: "e2e",
  /** Not *.test.ts, which Vitest picks up. */
  testMatch: "**/*.e2e.ts",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  /** Text only: the HTML report starts a server on failure and never exits. */
  reporter: "list",
  use: {
    ...devices["Desktop Chrome"],
    timezoneId: SERVER_TIME_ZONE,
    /** Say what is stuck soon, instead of waiting out the whole test. */
    actionTimeout: 5000,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
});
