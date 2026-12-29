import { createFileRoute } from "@tanstack/react-router";

import { AppLayout, getSidebarOpen, getViewer } from "#/features/household";
import { leaveFor } from "#/lib/leave-for.ts";

/** Everything behind sign-in and household membership. */
export const Route = createFileRoute("/_app")({
  beforeLoad: async () => {
    const viewer = await getViewer();

    if (!viewer) {
      leaveFor("/sign-in");
    }

    if (!viewer.household) {
      leaveFor("/onboarding");
    }

    return {
      user: viewer.user,
      household: viewer.household,
      sidebarOpen: getSidebarOpen(),
    };
  },
  component: AppLayout,
});
