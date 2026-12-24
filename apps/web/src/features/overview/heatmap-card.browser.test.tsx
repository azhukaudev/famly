import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser/context";
import { render } from "vitest-browser-react";

import { TooltipProvider } from "#/components/ui/tooltip.tsx";

import { HeatmapCard } from "./heatmap-card.tsx";

const HEATMAP = { today: "2026-12-20", days: [{ date: "2026-12-14", total: 1250 }] };

/** The card links to Spends, so it needs a router around it. */
function renderCard() {
  const router = createRouter({
    history: createMemoryHistory(),
    routeTree: createRootRoute({
      component: () => (
        <TooltipProvider>
          <HeatmapCard heatmap={HEATMAP} currency="EUR" />
        </TooltipProvider>
      ),
    }),
  });
  return render(<RouterProvider router={router} />);
}

describe("HeatmapCard", () => {
  it("opens scrolled to today when the year doesn't fit", async () => {
    await page.viewport(390, 800);
    const screen = await renderCard();

    // In view, and not only somewhere in the page.
    await expect.element(screen.getByRole("link")).toBeInViewport({ ratio: 1 });
    await expect.element(screen.getByText("Jan", { exact: true })).not.toBeInViewport();
  });

  it("shows the whole year when there is room", async () => {
    await page.viewport(1280, 800);
    const screen = await renderCard();

    await expect.element(screen.getByRole("link")).toBeInViewport({ ratio: 1 });
    await expect.element(screen.getByText("Jan", { exact: true })).toBeInViewport();
  });

  it("says what was spent when a day is pointed at, and links to its spends", async () => {
    await page.viewport(1280, 800);
    const screen = await renderCard();
    const day = screen.getByRole("link", { name: "Dec 14, 2026 · €12.50" });

    await expect.element(day).toHaveAttribute("href", "/spends?date=2026-12-14");
    await day.hover();
    await expect.element(screen.getByRole("tooltip")).toHaveTextContent("Dec 14, 2026 · €12.50");
  });
});
