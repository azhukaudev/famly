import { bindings, defineConfig } from "cf/config";

interface Copy {
  name: string;
  databaseId?: string;
  ownCounts: { auth: string; join: string };
}

const COPIES: Record<"production" | "staging", Copy> = {
  production: {
    name: "famly",
    databaseId: "dd6c110f-81a1-49c6-b49d-e1b5f3b34d27",
    ownCounts: { auth: "61001", join: "61002" },
  },
  staging: {
    name: "famly-staging",
    ownCounts: { auth: "61003", join: "61004" },
  },
};

export default defineConfig(({ mode }) => {
  const isStaging = mode === "staging";

  const { name, databaseId, ownCounts } =
    COPIES[isStaging ? "staging" : "production"];

  return {
    worker: {
      name,
      compatibilityDate: "2026-12-16",
      compatibilityFlags: ["nodejs_compat"],
      entrypoint: "@tanstack/react-start/server-entry",
      observability: {
        enabled: true,
        traces: { enabled: true, headSamplingRate: 1 },
      },
      workersDev: isStaging,
      previewUrls: false,
      env: {
        DB: bindings.d1({ id: databaseId, name }),
        AUTH_LIMITER: bindings.rateLimit({
          namespace: ownCounts.auth,
          simple: { limit: 3, period: 10 },
        }),
        JOIN_LIMITER: bindings.rateLimit({
          namespace: ownCounts.join,
          simple: { limit: 5, period: 60 },
        }),
        BETTER_AUTH_URL: bindings.secret(),
        BETTER_AUTH_SECRET: bindings.secret(),
      },
    },
  };
});
