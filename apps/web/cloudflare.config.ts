import { bindings, defineConfig } from "cf/config";

export default defineConfig(({ mode }) => {
  // A second copy of the app, to try migrations on first. See "Trying it on staging" in README.md.
  const isStaging = mode === "staging";
  const name = isStaging ? "famly-staging" : "famly";

  return {
    worker: {
      name,
      compatibilityDate: "2026-12-16",
      compatibilityFlags: ["nodejs_compat"],
      entrypoint: "@tanstack/react-start/server-entry",
      // Follows every request. Lower headSamplingRate when there are so many that it costs money.
      observability: { enabled: true, traces: { enabled: true, headSamplingRate: 1 } },
      workersDev: isStaging,
      previewUrls: false,
      env: {
        DB: bindings.d1({
          // Staging's id goes here once its database exists. Until then deploy:staging refuses.
          id: isStaging ? undefined : "dd6c110f-81a1-49c6-b49d-e1b5f3b34d27",
          name,
        }),
        // Workers on the same Cloudflare account that use the same namespace share its counts.
        AUTH_LIMITER: bindings.rateLimit({
          namespace: isStaging ? "61003" : "61001",
          simple: { limit: 3, period: 10 },
        }),
        JOIN_LIMITER: bindings.rateLimit({
          namespace: isStaging ? "61004" : "61002",
          simple: { limit: 5, period: 60 },
        }),
        BETTER_AUTH_URL: bindings.secret(),
        BETTER_AUTH_SECRET: bindings.secret(),
      },
    },
  };
});
