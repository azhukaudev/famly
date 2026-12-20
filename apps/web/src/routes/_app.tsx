import { createFileRoute, redirect } from "@tanstack/react-router";

import { AppLayout, getSidebarOpen, getViewer } from "#/features/family";

/** Everything behind sign-in and family membership. */
export const Route = createFileRoute("/_app")({
  beforeLoad: async () => {
    const viewer = await getViewer();
    if (!viewer) {
      throw redirect({ to: "/sign-in" });
    }
    if (!viewer.family) {
      throw redirect({ to: "/onboarding" });
    }
    return { user: viewer.user, family: viewer.family, sidebarOpen: getSidebarOpen() };
  },
  component: AppLayout,
});
