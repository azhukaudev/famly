import { Outlet, getRouteApi } from "@tanstack/react-router";

import { SidebarInset, SidebarProvider, SidebarTrigger } from "#/components/ui/sidebar.tsx";

import { useVisibleArea } from "#/hooks/use-visible-area.ts";

import { AppSidebar } from "./app-sidebar.tsx";

const routeApi = getRouteApi("/_app");

/** The signed-in shell: sidebar plus the current page. */
export function AppLayout() {
  const { user, family, sidebarOpen } = routeApi.useRouteContext();
  useVisibleArea();
  return (
    <SidebarProvider defaultOpen={sidebarOpen}>
      <AppSidebar family={family} user={user} />
      <SidebarInset className="min-w-0">
        <header className="sticky top-0 z-10 flex h-12 items-center bg-background/70 px-4 backdrop-blur-md">
          <SidebarTrigger className="-ml-1 pointer-coarse:-ml-3.5" />
        </header>
        <div className="mx-auto w-full max-w-5xl px-4 pb-8 sm:px-6">
          <Outlet />
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
