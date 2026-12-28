import { fileURLToPath } from "node:url";
import { defineConfig } from "vite-plus";

// Checks that run server functions at the same time, in every order (*.orders.ts).
export default defineConfig({
  resolve: {
    alias: {
      "cloudflare:workers": fileURLToPath(
        new URL("src/test/cloudflare-workers.ts", import.meta.url),
      ),
    },
  },
  test: {
    name: "orders",
    include: ["src/**/*.orders.ts"],
    hookTimeout: 120_000,
  },
});
