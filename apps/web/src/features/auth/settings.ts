import { z } from "zod";

/** What sign-in needs from the environment. Better Auth itself accepts less, and is unsafe then. */
export const authSettings = z.object({
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.union(
    [z.url({ protocol: /^https$/u }), z.url({ hostname: /^localhost$/u })],
    "Use the app's full address, with https unless it is localhost"
  ),
});
