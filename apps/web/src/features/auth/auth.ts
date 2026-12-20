import { env } from "cloudflare:workers";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { tanstackStartCookies } from "better-auth/tanstack-start";

import { db } from "#/db/index.ts";

// Without these, Better Auth would quietly fall back to unsafe defaults.
if (!env.BETTER_AUTH_SECRET || env.BETTER_AUTH_SECRET.length < 32) {
  throw new Error("BETTER_AUTH_SECRET must be set and at least 32 characters long.");
}
if (!env.BETTER_AUTH_URL || !URL.canParse(env.BETTER_AUTH_URL)) {
  throw new Error("BETTER_AUTH_URL must be set to the app's full address.");
}
const baseURL = new URL(env.BETTER_AUTH_URL);
if (baseURL.protocol !== "https:" && baseURL.hostname !== "localhost") {
  throw new Error("BETTER_AUTH_URL must use https (or be localhost).");
}

export const auth = betterAuth({
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, { provider: "sqlite" }),
  emailAndPassword: {
    enabled: true,
  },
  user: {
    // Avatar fields, so sessions include them. Changed only through updateProfile.
    additionalFields: {
      icon: { type: "string", required: false, defaultValue: "smile", input: false },
      color: { type: "string", required: false, defaultValue: "#64748b", input: false },
    },
  },
  // On by default only when NODE_ENV is "production", which Workers don't set.
  // Counts live in D1 because Worker instances share no memory.
  rateLimit: {
    enabled: true,
    storage: "database",
    // Read on every page load; counting it would add a write each time.
    customRules: { "/get-session": false },
  },
  advanced: {
    // Cloudflare puts the real visitor address here.
    ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] },
  },
  plugins: [tanstackStartCookies()],
});
