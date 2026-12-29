import { redirect } from "@tanstack/react-router";

type Leave = (to: "/" | "/sign-in" | "/onboarding") => never;

type LoadAgain = (href: string) => never;

/**
 * Opens another page instead of this one, from a route's `beforeLoad`. Typed by hand, so that
 * TypeScript knows nothing runs after it.
 */
export const leaveFor: Leave = (to) => {
  redirect({ to, throw: true });

  throw new Error(`Can't leave for ${to}.`);
};

/** Has the browser load a new page, with nothing in memory. For a route's `beforeLoad`. */
export const loadAgain: LoadAgain = (href) => {
  redirect({ href, reloadDocument: true, throw: true });

  throw new Error(`Can't load ${href} again.`);
};
