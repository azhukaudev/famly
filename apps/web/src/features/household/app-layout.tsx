import { Outlet, getRouteApi } from "@tanstack/react-router";

import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "#/components/ui/sidebar.tsx";

import { AppSidebar } from "./app-sidebar.tsx";

const routeApi = getRouteApi("/_app");

/** The signed-in shell: sidebar plus the current page. */
export const AppLayout = () => {
  const { user, household, sidebarOpen } = routeApi.useRouteContext();

  return (
    <SidebarProvider defaultOpen={sidebarOpen}>
      <AppSidebar household={household} user={user} />
      <SidebarInset>
        <header className="bg-background/70 sticky top-0 z-10 flex h-12 items-center px-4 backdrop-blur-md">
          <SidebarTrigger className="-ml-1" />
        </header>
        <div className="mx-auto w-full max-w-5xl px-6 pb-8">
          <Outlet />
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
};
