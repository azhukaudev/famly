import { fileURLToPath } from "node:url";
import { defineConfig } from "vite-plus";

// Tests of logic and server functions (*.test.ts) run in Node. Stryker runs these too, which is why
// the database tests run here as well as in vitest.config.workers.ts.
export default defineConfig({
  resolve: {
    alias: {
      "cloudflare:workers": fileURLToPath(
        new URL("src/test/cloudflare-workers.ts", import.meta.url),
      ),
    },
  },
  test: {
    name: "node",
    include: ["src/**/*.test.ts"],
    setupFiles: ["src/test/stryker-seed.ts"],
    // Makes it use the Vitest that runs the tests, and not a second copy.
    server: { deps: { inline: ["@fast-check/vitest"] } },
  },
});
