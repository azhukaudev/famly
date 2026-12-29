/** Front door: browser-safe. Server-only helpers live in ./server.ts. */
export { authClient, authError } from "./auth-client.ts";

export { SignInPage } from "./sign-in-page.tsx";

export { SignUpPage } from "./sign-up-page.tsx";
