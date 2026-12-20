import { createFileRoute, redirect } from "@tanstack/react-router";

import { getViewer, OnboardingPage } from "#/features/family";

export const Route = createFileRoute("/onboarding")({
  head: () => ({ meta: [{ title: "Set up your family · Famly" }] }),
  beforeLoad: async () => {
    const viewer = await getViewer();
    if (!viewer) {
      throw redirect({ to: "/sign-in" });
    }
    if (viewer.family) {
      throw redirect({ to: "/" });
    }
  },
  component: OnboardingPage,
});
