import { createFileRoute } from "@tanstack/react-router";

import { SignUpPage } from "#/features/auth";
import { getViewer } from "#/features/family";
import { leaveFor } from "#/lib/leave-for.ts";

export const Route = createFileRoute("/sign-up")({
  beforeLoad: async () => {
    if (await getViewer()) {
      leaveFor("/");
    }
  },
  head: () => ({ meta: [{ title: "Create account · Famly" }] }),
  component: SignUpPage,
});
