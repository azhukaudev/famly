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
  rateLimit: {
    // On by default only when NODE_ENV is "production", which Workers don't set.
    enabled: true,
    // Cloudflare counts, so the limit is AUTH_LIMITER's, whatever Better Auth's rule says.
    customStorage: {
      consume: async (key) => {
        const { success } = await env.AUTH_LIMITER.limit({ key });
        return { allowed: success, retryAfter: null };
      },
    },
    // The limit is for guessing passwords and making accounts. These two do neither.
    customRules: { "/get-session": false, "/sign-out": false },
  },
  advanced: {
    // Cloudflare puts the real visitor address here.
    ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] },
  },
  plugins: [tanstackStartCookies()],
});
