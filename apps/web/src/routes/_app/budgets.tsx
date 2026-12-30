import { Outlet, createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/budgets")({
  component: Outlet,
});
