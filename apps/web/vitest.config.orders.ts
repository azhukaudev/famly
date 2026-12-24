import { defineConfig } from "vite-plus";

// Checks that run server functions at the same time, in every order (*.orders.ts).
export default defineConfig({
  test: {
    name: "orders",
    include: ["src/**/*.orders.ts"],
    hookTimeout: 120_000,
  },
});
