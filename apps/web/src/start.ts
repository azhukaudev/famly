import { isNotFound, isRedirect } from "@tanstack/react-router";
import {
  createCsrfMiddleware,
  createMiddleware,
  createStart,
} from "@tanstack/react-start";

import { shownError, UserError } from "#/lib/errors.ts";
import { log } from "#/lib/log.ts";
import { HOUSEHOLD_HEADER, shownHousehold } from "#/lib/shown-household.ts";

const nameHousehold = createMiddleware({ type: "function" }).client(
  async ({ next }) => {
    const id = shownHousehold();

    return await next({
      headers: id === null ? {} : { [HOUSEHOLD_HEADER]: id },
    });
  }
);

const hideServerErrors = createMiddleware({ type: "function" }).server(
  async ({ next }) => {
    try {
      return await next();
    } catch (error) {
      if (isRedirect(error) || isNotFound(error)) {
        throw error;
      }

      if (!(error instanceof UserError)) {
        log("error", "A server function failed", error);
      }

      throw shownError(error);
    }
  }
);

const csrf = createCsrfMiddleware({
  filter: ({ handlerType }) => handlerType === "serverFn",
});

const securityHeaders = createMiddleware().server(async (request) => {
  const result = await request.next();
  const { headers } = result.response;
  headers.set(
    "Content-Security-Policy",
    "frame-ancestors 'none'; base-uri 'self'; object-src 'none'"
  );
  headers.set("X-Frame-Options", "DENY");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set(
    "Strict-Transport-Security",
    "max-age=31536000; includeSubDomains"
  );

  return result;
});

export const startInstance = createStart(() => ({
  requestMiddleware: [securityHeaders, csrf],
  functionMiddleware: [nameHousehold, hideServerErrors],
}));
