import { createFileRoute } from "@tanstack/react-router";

import { auth } from "#/features/auth/server";

// Only the endpoints the app uses. Every other path would get its own rate-limit row.
const USED_PATHS = new Set([
  "/api/auth/get-session",
  "/api/auth/sign-in/email",
  "/api/auth/sign-up/email",
  "/api/auth/sign-out",
  "/api/auth/change-password",
]);

function handle({ request }: { request: Request }) {
  if (!USED_PATHS.has(new URL(request.url).pathname)) {
    return new Response("Not Found", { status: 404 });
  }
  return auth.handler(request);
}

export const Route = createFileRoute("/api/auth/$")({
  server: {
    handlers: { GET: handle, POST: handle },
  },
});
