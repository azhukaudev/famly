import { createFileRoute } from "@tanstack/react-router";

import { AppLayout, getSidebarOpen, getViewer } from "#/features/household";
import { leaveFor, loadAgain } from "#/lib/leave-for.ts";
import { canShow } from "#/lib/shown-household.ts";

/** Everything behind sign-in and household membership. */
export const Route = createFileRoute("/_app")({
  beforeLoad: async ({ location }) => {
    const viewer = await getViewer();

    if (!viewer) {
      leaveFor("/sign-in");
    }

    if (!viewer.household) {
      leaveFor("/onboarding");
    }

    if (!canShow(viewer.household.id)) {
      loadAgain(location.href);
    }

    return {
      user: viewer.user,
      household: viewer.household,
      households: viewer.households,
      sidebarOpen: getSidebarOpen(),
    };
  },
  component: AppLayout,
});
