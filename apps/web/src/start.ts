import { isNotFound, isRedirect } from "@tanstack/react-router";
import { createCsrfMiddleware, createMiddleware, createStart } from "@tanstack/react-start";

import { UserError } from "#/lib/errors.ts";
import { log } from "#/lib/log.ts";

/** Server functions show UserError messages; everything else is logged and hidden. */
const hideServerErrors = createMiddleware({ type: "function" }).server(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    if (isRedirect(error) || isNotFound(error)) {
      throw error;
    }
    if (error instanceof UserError) {
      // A fresh error, so no cause (like a SQL error) travels to the browser.
      // oxlint-disable-next-line preserve-caught-error
      throw new Error(error.message);
    }
    log("error", "A server function failed", error);
    // No cause on purpose: it would carry the real error to the browser.
    // oxlint-disable-next-line preserve-caught-error
    throw new Error("Something went wrong. Try again.");
  }
});

/** Server function calls must come from this site's own pages. */
const csrf = createCsrfMiddleware({ filter: ({ handlerType }) => handlerType === "serverFn" });

/** Basic hardening headers. No script CSP yet: Start adds inline scripts that would need nonces. */
const securityHeaders = createMiddleware().server(async ({ next }) => {
  const result = await next();
  const headers = result.response.headers;
  headers.set(
    "Content-Security-Policy",
    "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
  );
  headers.set("X-Frame-Options", "DENY");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  return result;
});

export const startInstance = createStart(() => ({
  requestMiddleware: [securityHeaders, csrf],
  functionMiddleware: [hideServerErrors],
}));
