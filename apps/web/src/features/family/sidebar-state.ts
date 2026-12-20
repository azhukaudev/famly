import { createIsomorphicFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";

// The shadcn sidebar saves its open state in this cookie.
const COOKIE = "sidebar_state";

/** Whether the sidebar was left open (the default), read the same way on server and browser. */
export const getSidebarOpen = createIsomorphicFn()
  .server(() => getCookie(COOKIE) !== "false")
  .client(() => !document.cookie.split("; ").includes(`${COOKIE}=false`));
