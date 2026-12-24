import { defineConfig } from "vite-plus";

// Tests of logic and server functions (*.test.ts) run in Node. Stryker runs these too.
export default defineConfig({
  test: {
    name: "node",
    include: ["src/**/*.test.ts"],
    setupFiles: ["src/test/stryker-seed.ts"],
    // Makes it use the Vitest that runs the tests, and not a second copy.
    server: { deps: { inline: ["@fast-check/vitest"] } },
  },
});
