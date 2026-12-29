import { redirect } from "@tanstack/react-router";

type Leave = (to: "/" | "/sign-in" | "/onboarding") => never;

/**
 * Opens another page instead of this one, from a route's `beforeLoad`. Typed by hand, so that
 * TypeScript knows nothing runs after it.
 */
export const leaveFor: Leave = (to) => {
  redirect({ to, throw: true });

  throw new Error(`Can't leave for ${to}.`);
};
