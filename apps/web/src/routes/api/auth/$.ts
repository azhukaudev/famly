import { createFileRoute } from "@tanstack/react-router";

import { log } from "#/lib/log.ts";
import { auth } from "#/features/auth/server";

// Only the endpoints the app uses.
const USED_PATHS = new Set([
  "/api/auth/get-session",
  "/api/auth/sign-in/email",
  "/api/auth/sign-up/email",
  "/api/auth/sign-out",
  "/api/auth/change-password",
]);

async function handle({ request }: { request: Request }) {
  if (!USED_PATHS.has(new URL(request.url).pathname)) {
    return new Response("Not Found", { status: 404 });
  }
  try {
    return await auth.handler(request);
  } catch (error) {
    log("error", "A sign-in or account request failed", error);
    return new Response(null, { status: 500 });
  }
}

export const Route = createFileRoute("/api/auth/$")({
  server: {
    handlers: { GET: handle, POST: handle },
  },
});
