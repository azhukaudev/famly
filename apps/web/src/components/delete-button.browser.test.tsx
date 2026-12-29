import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser/context";
import { render } from "vitest-browser-react";

import { DeleteButton } from "./delete-button.tsx";

const renderButton = async (onDelete: () => Promise<void>) =>
  await render(
    <QueryClientProvider client={new QueryClient()}>
      <DeleteButton
        label="Delete rent"
        title="Delete Rent?"
        description="Gone."
        onDelete={onDelete}
      />
      <DeleteButton
        label="Delete food"
        title="Delete Food?"
        description="Gone."
        onDelete={onDelete}
      />
    </QueryClientProvider>
  );

describe(DeleteButton, () => {
  it("deletes nothing when the question is dismissed, and gives focus back", async () => {
    const deleted = vi.fn<() => void>();

    const screen = await renderButton(async () => {
      await Promise.resolve();
      deleted();
    });

    const trigger = screen.getByRole("button", { name: "Delete rent" });

    await trigger.click();

    await expect.element(screen.getByRole("alertdialog")).toBeVisible();
    await expect
      .element(screen.getByRole("button", { name: "Cancel" }))
      .toHaveFocus();

    await userEvent.keyboard("{Enter}");

    await expect
      .element(screen.getByRole("alertdialog"))
      .not.toBeInTheDocument();
    await expect.element(trigger).toHaveFocus();
    expect(deleted).not.toHaveBeenCalled();
  });

  it("asks only about its own thing", async () => {
    const screen = await renderButton(async () => {});
    await screen.getByRole("button", { name: "Delete rent" }).click();

    await expect.element(screen.getByText("Delete Rent?")).toBeVisible();
    await expect
      .element(screen.getByText("Delete Food?"))
      .not.toBeInTheDocument();
  });

  it("stays open and locked until the delete is done", async () => {
    const answer = Promise.withResolvers<undefined>();

    const asked = vi.fn<() => void>();

    const screen = await renderButton(async () => {
      asked();
      await answer.promise;
    });

    await screen.getByRole("button", { name: "Delete rent" }).click();
    const confirm = screen.getByRole("button", { name: "Delete", exact: true });
    await confirm.click();

    await expect.element(confirm).toBeDisabled();

    expect(asked).toHaveBeenCalledOnce();

    answer.resolve(undefined);

    await expect
      .element(screen.getByRole("alertdialog"))
      .not.toBeInTheDocument();
  });

  it("shows why a delete failed, and forgets it when opened again", async () => {
    const screen = await renderButton(async () => {
      await Promise.reject(new Error("Still in use."));
    });

    const trigger = screen.getByRole("button", { name: "Delete rent" });

    await trigger.click();
    await screen.getByRole("button", { name: "Delete", exact: true }).click();

    await expect
      .element(screen.getByRole("alert"))
      .toHaveTextContent("Still in use.");

    await userEvent.keyboard("{Escape}");
    await trigger.click();

    await expect.element(screen.getByRole("alertdialog")).toBeVisible();
    await expect.element(screen.getByRole("alert")).not.toBeInTheDocument();
  });
});
