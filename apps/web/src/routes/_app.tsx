import { createFileRoute } from "@tanstack/react-router";

import { AppLayout, getSidebarOpen, getViewer } from "#/features/family";
import { leaveFor } from "#/lib/leave-for.ts";

/** Everything behind sign-in and family membership. */
export const Route = createFileRoute("/_app")({
  beforeLoad: async () => {
    const viewer = await getViewer();

    if (!viewer) {
      leaveFor("/sign-in");
    }

    if (!viewer.family) {
      leaveFor("/onboarding");
    }

    return {
      user: viewer.user,
      family: viewer.family,
      sidebarOpen: getSidebarOpen(),
    };
  },
  component: AppLayout,
});
