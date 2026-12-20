import { bindings, defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "famly",
    compatibilityDate: "2026-12-16",
    compatibilityFlags: ["nodejs_compat"],
    entrypoint: "@tanstack/react-start/server-entry",
    observability: { enabled: true },
    workersDev: false,
    previewUrls: false,
    env: {
      DB: bindings.d1({ id: "dd6c110f-81a1-49c6-b49d-e1b5f3b34d27", name: "famly" }),
      BETTER_AUTH_URL: bindings.secret(),
      BETTER_AUTH_SECRET: bindings.secret(),
    },
  },
});
