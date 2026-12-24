import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser/context";
import { render } from "vitest-browser-react";

import type { Analytics } from "./api.ts";
import { PaceCard } from "./pace-card.tsx";

// €100 a day for 10 days leaves €500 of the €1,500: gone in 5 more, on Jan 15.
const ANALYTICS: Analytics = {
  period: { id: "p", name: null, startDate: "2027-01-01", endDate: "2027-01-31" },
  today: "2027-01-10",
  earned: 150_000,
  toPay: 0,
  days: [{ date: "2027-01-01", total: 100_000, everyday: 100_000 }],
  categories: [],
};

const renderCard = (analytics: Partial<Analytics> = {}) =>
  render(<PaceCard analytics={{ ...ANALYTICS, ...analytics }} currency="EUR" />);

/** Where an element is on the screen. */
const box = (locator: { element: () => Element }) => locator.element().getBoundingClientRect();

describe("PaceCard", () => {
  it("draws the chart and says when the money runs out", async () => {
    await page.viewport(1280, 800);
    const screen = await renderCard();

    // The date is under the chart too, so look in the numbers only.
    await expect.element(screen.getByRole("definition").getByText("Jan 15")).toBeVisible();
    await expect.element(screen.getByText("Earned €1,500.00")).toBeVisible();
  });

  it("tells the amount of the day under the pointer", async () => {
    await page.viewport(1280, 800);
    const screen = await renderCard();
    const chart = screen.getByRole("application", { name: "Spending pace" });
    await expect.element(chart).toBeVisible();
    const { width, height } = box(chart);

    await chart.hover({ position: { x: 20, y: height / 2 } });
    await expect.element(screen.getByText("Jan 1, 2027")).toBeVisible();
    await expect.element(screen.getByText("Spent · €1,000.00")).toBeVisible();

    // 21 more days at €100.
    await chart.hover({ position: { x: width - 20, y: height / 2 } });
    await expect.element(screen.getByText("Jan 31, 2027")).toBeVisible();
    await expect.element(screen.getByText("At this pace · €3,100.00")).toBeVisible();
  });

  it("puts the numbers beside the title, or under it when the card is narrow", async () => {
    await page.viewport(1280, 800);
    const screen = await renderCard();
    const title = screen.getByText("Spending pace");
    const stat = screen.getByText("Money runs out");

    expect(box(stat).left).toBeGreaterThan(box(title).right);
    await page.viewport(390, 800);
    await expect.poll(() => box(stat).top - box(title).bottom).toBeGreaterThan(0);
  });

  it("has nothing to draw without income and spends", async () => {
    const screen = await renderCard({ earned: 0, days: [] });

    await expect.element(screen.getByText("No income or spends yet")).toBeVisible();
    await expect.element(screen.getByRole("application")).not.toBeInTheDocument();
  });
});
