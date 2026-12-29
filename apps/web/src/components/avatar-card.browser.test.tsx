import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-react";

import { AvatarCard } from "./avatar-card.tsx";

type OnSave = ComponentProps<typeof AvatarCard>["onSave"];

type Saved = Awaited<ReturnType<OnSave>>;

const saved = { name: "Foxes", color: "#64748b", icon: "house" };

const renderCard = async (
  answer: (changes: Parameters<OnSave>[0]) => Saved | Promise<Saved>
) => {
  const sent = vi.fn<(changes: Parameters<OnSave>[0]) => void>();

  const screen = await render(
    <QueryClientProvider client={new QueryClient()}>
      <AvatarCard
        saved={saved}
        fallbackIcon="house"
        emptyNameError="Enter a name"
        locked={{ label: "Currency", value: "EUR" }}
        onSave={async (changes) => {
          sent(changes);

          return await answer(changes);
        }}
      />
    </QueryClientProvider>
  );

  return {
    sent,
    screen,
    name: screen.getByLabelText("Name"),
    button: screen.getByRole("button", { name: /^Saved?$/u }),
  };
};

describe(AvatarCard, () => {
  it("saves only what was changed, and shows what someone else changed", async () => {
    const { sent, screen, name, button } = await renderCard((changes) => ({
      ...saved,
      color: "#22c55e",
      ...changes,
    }));

    await name.fill(" Owls ");
    await button.click();

    await expect.element(button).toHaveTextContent("Saved");
    await expect.element(name).toHaveValue("Owls");
    await expect
      .element(screen.getByRole("radio", { name: "#22c55e" }))
      .toBeChecked();

    await name.fill("Hawks");
    await button.click();

    await expect.element(name).toHaveValue("Hawks");
    expect(sent.mock.calls.map(([changes]) => changes)).toStrictEqual([
      { name: "Owls" },
      { name: "Hawks" },
    ]);
  });

  it("shows what is saved when nothing was changed here", async () => {
    const { sent, name, button } = await renderCard(() => ({
      ...saved,
      name: "Hawks",
    }));

    await name.fill("Owls");
    await name.fill(" Foxes ");
    await button.click();

    await expect.element(button).toHaveTextContent("Saved");
    await expect.element(name).toHaveValue("Hawks");
    expect(sent).toHaveBeenCalledExactlyOnceWith({});
  });

  it("sends the old name after a save that failed, as the new one may be saved", async () => {
    let isDown = true;

    const { sent, screen, name, button } = await renderCard((changes) => {
      if (isDown) {
        throw new Error("No connection.");
      }

      return { ...saved, ...changes };
    });

    await name.fill("Owls");
    await button.click();

    await expect
      .element(screen.getByRole("alert"))
      .toHaveTextContent("No connection.");

    isDown = false;
    await name.fill("Foxes");
    await button.click();

    await expect.element(button).toHaveTextContent("Saved");
    await expect.element(screen.getByRole("alert")).not.toBeInTheDocument();
    expect(sent).toHaveBeenLastCalledWith({ name: "Foxes" });
  });

  it("keeps what is typed during a save, also the old name", async () => {
    const answer = Promise.withResolvers<undefined>();

    const { sent, name, button } = await renderCard(async (changes) => {
      await answer.promise;

      return { ...saved, ...changes };
    });

    await name.fill("Owls");
    await button.click();

    await expect.element(button).toBeDisabled();

    await name.fill("Foxes");
    answer.resolve(undefined);

    await expect.element(button).toBeEnabled();
    await expect.element(name).toHaveValue("Foxes");

    await button.click();

    expect(sent).toHaveBeenLastCalledWith({ name: "Foxes" });
  });

  it("keeps the changes of a save that failed", async () => {
    const secondTry = Promise.withResolvers<Parameters<OnSave>[0]>();
    let tries = 0;

    const { screen, name, button } = await renderCard((changes) => {
      tries += 1;

      if (tries === 2) {
        secondTry.resolve(changes);
      }

      throw new Error("No connection.");
    });

    await name.fill("Owls");
    await button.click();

    await expect
      .element(screen.getByRole("alert"))
      .toHaveTextContent("No connection.");
    await expect.element(button).not.toHaveTextContent("Saved");
    await expect.element(name).toHaveValue("Owls");

    await button.click();

    await expect(secondTry.promise).resolves.toStrictEqual({ name: "Owls" });
  });
});
