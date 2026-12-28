import { bindings, defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "famly",
    compatibilityDate: "2026-12-16",
    compatibilityFlags: ["nodejs_compat"],
    entrypoint: "@tanstack/react-start/server-entry",
    // Follows every request. Lower headSamplingRate when there are so many that it costs money.
    observability: { enabled: true, traces: { enabled: true, headSamplingRate: 1 } },
    workersDev: false,
    previewUrls: false,
    env: {
      DB: bindings.d1({ id: "dd6c110f-81a1-49c6-b49d-e1b5f3b34d27", name: "famly" }),
      // Workers on the same Cloudflare account that use the same namespace share its counts.
      AUTH_LIMITER: bindings.rateLimit({ namespace: "61001", simple: { limit: 3, period: 10 } }),
      JOIN_LIMITER: bindings.rateLimit({ namespace: "61002", simple: { limit: 5, period: 60 } }),
      BETTER_AUTH_URL: bindings.secret(),
      BETTER_AUTH_SECRET: bindings.secret(),
    },
  },
});
