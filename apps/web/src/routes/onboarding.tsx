import { createFileRoute } from "@tanstack/react-router";

import { getViewer, OnboardingPage } from "#/features/household";
import { leaveFor } from "#/lib/leave-for.ts";

export const Route = createFileRoute("/onboarding")({
  beforeLoad: async () => {
    const viewer = await getViewer();

    if (!viewer) {
      leaveFor("/sign-in");
    }

    if (viewer.household) {
      leaveFor("/");
    }
  },
  head: () => ({ meta: [{ title: "Set up your household · Famly" }] }),
  component: OnboardingPage,
});
