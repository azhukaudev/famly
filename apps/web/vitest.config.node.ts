import { defineConfig } from "vite-plus";

import { nodeStandIns } from "./src/testing/stand-ins.ts";

/**
 * Tests of logic and server functions (*.test.ts) run in Node. Stryker runs these too, which is why
 * the database tests run here as well as in vitest.config.workers.ts.
 */
export default defineConfig({
  plugins: [nodeStandIns],
  test: {
    name: "node",
    include: ["src/**/*.test.ts"],
    setupFiles: ["src/testing/stryker-seed.ts"],
    /** Makes it use the Vitest that runs the tests, and not a second copy. */
    server: { deps: { inline: ["@fast-check/vitest"] } },
  },
});
