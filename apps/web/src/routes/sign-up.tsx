import { createFileRoute, redirect } from "@tanstack/react-router";

import { SignUpPage } from "#/features/auth";
import { getViewer } from "#/features/family";

export const Route = createFileRoute("/sign-up")({
  head: () => ({ meta: [{ title: "Create account · Famly" }] }),
  beforeLoad: async () => {
    if (await getViewer()) {
      throw redirect({ to: "/" });
    }
  },
  component: SignUpPage,
});
