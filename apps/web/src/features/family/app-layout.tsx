import { Outlet, getRouteApi } from "@tanstack/react-router";

import { AppHeader } from "./app-header.tsx";

const routeApi = getRouteApi("/_app");

/** The signed-in shell: header plus the current page. */
export function AppLayout() {
  const { user, family } = routeApi.useRouteContext();
  return (
    <>
      <AppHeader family={family} user={user} />
      <main className="mx-auto max-w-5xl px-6 py-8">
        <Outlet />
      </main>
    </>
  );
}
