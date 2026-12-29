import { defineConfig } from "vite-plus";

import { nodeStandIns } from "./src/testing/stand-ins.ts";

/** Checks that run server functions at the same time, in every order (*.orders.ts). */
export default defineConfig({
  plugins: [nodeStandIns],
  test: { name: "orders", include: ["src/**/*.orders.ts"] },
});
