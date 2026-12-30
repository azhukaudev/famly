import { Outlet, getRouteApi } from "@tanstack/react-router";

import { SidebarInset, SidebarProvider } from "#/components/ui/sidebar.tsx";
import { Toaster } from "#/components/ui/sonner.tsx";

import { AppHeader } from "./app-header.tsx";
import { AppSidebar } from "./app-sidebar.tsx";

const routeApi = getRouteApi("/_app");

/** The signed-in shell: sidebar, header and the current page. */
export const AppLayout = () => {
  const { user, household, households, sidebarOpen } =
    routeApi.useRouteContext();

  return (
    <SidebarProvider defaultOpen={sidebarOpen}>
      <AppSidebar />
      <SidebarInset data-household={household.id}>
        <AppHeader household={household} households={households} user={user} />
        <div className="mx-auto w-full max-w-5xl px-6 pb-8">
          <Outlet />
        </div>
      </SidebarInset>
      <Toaster
        theme="light"
        toastOptions={{ className: "pointer-events-auto" }}
      />
    </SidebarProvider>
  );
};
