import { createFileRoute } from "@tanstack/react-router";

import { SignInPage } from "#/features/auth";
import { getViewer } from "#/features/household";
import { leaveFor } from "#/lib/leave-for.ts";

export const Route = createFileRoute("/sign-in")({
  beforeLoad: async () => {
    if (await getViewer()) {
      leaveFor("/");
    }
  },
  head: () => ({ meta: [{ title: "Sign in · Famly" }] }),
  component: SignInPage,
});
