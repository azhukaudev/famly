import { defineConfig } from "vite-plus";

// Tests of logic and server functions (*.test.ts) run in Node.
export default defineConfig({
  test: {
    name: "node",
    include: ["src/**/*.test.ts"],
    // Makes it use the Vitest that runs the tests, and not a second copy.
    server: { deps: { inline: ["@fast-check/vitest"] } },
  },
});
