/// <reference types="node" />
import { fileURLToPath } from "node:url";

import type { Plugin } from "vite-plus";

const standIns = (database: URL, modules: Record<string, URL> = {}) => {
  const byName = new Map(
    Object.entries({
      "@tanstack/react-start": new URL("server-fn.ts", import.meta.url),
      "@tanstack/react-start/server": new URL("session.ts", import.meta.url),
      ...modules,
    })
  );

  const byFile = new Map([
    [fileURLToPath(new URL("../db/index.ts", import.meta.url)), database],
    [fileURLToPath(new URL("db.ts", import.meta.url)), database],
    [
      fileURLToPath(new URL("../features/auth/auth.ts", import.meta.url)),
      new URL("session.ts", import.meta.url),
    ],
  ]);

  return {
    name: "stand-ins",
    enforce: "pre",
    async resolveId(source, importer) {
      const found = byName.has(source)
        ? null
        : await this.resolve(source, importer, { skipSelf: true });

      const standIn = byName.get(source) ?? byFile.get(found?.id ?? "");

      return standIn ? fileURLToPath(standIn) : null;
    },
  } satisfies Plugin;
};

/**
 * What tests get in place of the parts only a running app has: server functions run without a
 * request, on a test database, for whoever `signInAs` names.
 */
export const nodeStandIns = standIns(new URL("db.ts", import.meta.url), {
  "cloudflare:workers": new URL("cloudflare-workers.ts", import.meta.url),
});

/** The same in the Workers runtime, which has a real D1 and its own `cloudflare:workers`. */
export const workersStandIns = standIns(
  new URL("db.workers.ts", import.meta.url)
);
