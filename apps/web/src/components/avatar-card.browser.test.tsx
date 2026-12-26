import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-react";

import { AvatarCard } from "./avatar-card.tsx";

type OnSave = ComponentProps<typeof AvatarCard>["onSave"];
const saved = { name: "Foxes", color: "#64748b", icon: "house" };

async function renderCard(onSave: OnSave) {
  const save = vi.fn<OnSave>(onSave);
  const screen = await render(
    <QueryClientProvider client={new QueryClient()}>
      <AvatarCard
        saved={saved}
        fallbackIcon="house"
        emptyNameError="Enter a name"
        locked={{ label: "Currency", value: "EUR" }}
        onSave={save}
      />
    </QueryClientProvider>,
  );
  return {
    save,
    screen,
    name: screen.getByLabelText("Name"),
    button: screen.getByRole("button", { name: /^Saved?$/ }),
  };
}

describe("AvatarCard", () => {
  it("saves only what was changed, and shows what someone else changed", async () => {
    const { save, screen, name, button } = await renderCard(async (changes) => ({
      ...saved,
      color: "#22c55e",
      ...changes,
    }));
    await name.fill(" Owls ");
    await button.click();

    await expect.element(button).toHaveTextContent("Saved");
    await expect.element(name).toHaveValue("Owls");
    await expect.element(screen.getByRole("radio", { name: "#22c55e" })).toBeChecked();
    // The other look isn't a change made here, so it isn't sent back.
    await name.fill("Hawks");
    await button.click();
    await expect.element(name).toHaveValue("Hawks");
    expect(save.mock.calls.map(([changes]) => changes)).toEqual([
      { name: "Owls" },
      { name: "Hawks" },
    ]);
  });

  it("shows what is saved when nothing was changed here", async () => {
    const { save, name, button } = await renderCard(async () => ({ ...saved, name: "Hawks" }));
    await name.fill("Owls");
    await name.fill(" Foxes ");
    await button.click();
    await expect.element(button).toHaveTextContent("Saved");
    await expect.element(name).toHaveValue("Hawks");
    expect(save).toHaveBeenCalledExactlyOnceWith({}, expect.anything());
  });

  it("sends the old name after a save that failed, as the new one may be saved", async () => {
    const { save, screen, name, button } = await renderCard(async (changes) => ({
      ...saved,
      ...changes,
    }));
    save.mockRejectedValueOnce(new Error("No connection."));
    await name.fill("Owls");
    await button.click();
    await expect.element(screen.getByRole("alert")).toHaveTextContent("No connection.");
    await name.fill("Foxes");
    await button.click();
    await expect.element(button).toHaveTextContent("Saved");
    await expect.element(screen.getByRole("alert")).not.toBeInTheDocument();
    expect(save).toHaveBeenLastCalledWith({ name: "Foxes" }, expect.anything());
  });

  it("keeps what is typed during a save, also the old name", async () => {
    const finish: Array<() => void> = [];
    const { save, name, button } = await renderCard(
      (changes) =>
        new Promise((resolve) => {
          finish.push(() => resolve({ ...saved, ...changes }));
        }),
    );
    await name.fill("Owls");
    await button.click();
    await expect.element(button).toBeDisabled();
    await name.fill("Foxes");
    finish[0]?.();
    await expect.element(button).toBeEnabled();
    await expect.element(name).toHaveValue("Foxes");

    await button.click();
    expect(save).toHaveBeenLastCalledWith({ name: "Foxes" }, expect.anything());
  });

  it("keeps the changes of a save that failed", async () => {
    const { save, screen, name, button } = await renderCard(async () => {
      throw new Error("No connection.");
    });
    await name.fill("Owls");
    await button.click();
    await expect.element(screen.getByRole("alert")).toHaveTextContent("No connection.");
    await expect.element(button).not.toHaveTextContent("Saved");
    await expect.element(name).toHaveValue("Owls");
    await button.click();
    await vi.waitFor(() => expect(save).toHaveBeenCalledTimes(2));
    expect(save).toHaveBeenLastCalledWith({ name: "Owls" }, expect.anything());
  });
});
