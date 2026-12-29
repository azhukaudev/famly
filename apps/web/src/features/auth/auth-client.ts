import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient();

/** What to tell the person when an auth call failed, also when it got no answer at all. */
export const authError = async (
  call: Promise<{ error: { message?: string } | null }>
) => {
  const unknown = "Something went wrong. Try again.";

  try {
    const { error } = await call;

    return error && (error.message ?? unknown);
  } catch {
    return unknown;
  }
};
