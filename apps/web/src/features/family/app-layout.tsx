import { Outlet, getRouteApi } from "@tanstack/react-router";

import { SidebarInset, SidebarProvider, SidebarTrigger } from "#/components/ui/sidebar.tsx";

import { AppSidebar } from "./app-sidebar.tsx";

const routeApi = getRouteApi("/_app");

/** The signed-in shell: sidebar plus the current page. */
export function AppLayout() {
  const { user, family, sidebarOpen } = routeApi.useRouteContext();
  return (
    <SidebarProvider defaultOpen={sidebarOpen}>
      <AppSidebar family={family} user={user} />
      <SidebarInset>
        <header className="flex h-12 items-center px-4">
          <SidebarTrigger className="-ml-1" />
        </header>
        <div className="mx-auto w-full max-w-5xl px-6 pb-8">
          <Outlet />
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
