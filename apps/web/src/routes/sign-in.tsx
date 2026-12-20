import { createFileRoute, redirect } from "@tanstack/react-router";

import { SignInPage } from "#/features/auth";
import { getViewer } from "#/features/family";

export const Route = createFileRoute("/sign-in")({
  beforeLoad: async () => {
    if (await getViewer()) {
      throw redirect({ to: "/" });
    }
  },
  head: () => ({ meta: [{ title: "Sign in · Famly" }] }),
  component: SignInPage,
});
