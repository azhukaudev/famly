import { defineConfig } from "vite-plus";

// Tests of logic and server functions (*.test.ts) run in Node.
export default defineConfig({
  test: {
    name: "node",
    include: ["src/**/*.test.ts"],
  },
});
