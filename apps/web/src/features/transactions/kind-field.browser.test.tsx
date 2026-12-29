import { useState } from "react";
import { describe, expect, it } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser/context";
import { render } from "vitest-browser-react";

import type { TransactionKind } from "#/lib/transaction-kinds.ts";

import { KindField } from "./kind-field.tsx";

const Form = ({ start }: { start: TransactionKind }) => {
  const [value, setValue] = useState(start);

  return (
    <form>
      <KindField
        field={{ name: "kind", state: { value }, handleChange: setValue }}
      />
      <input aria-label="Amount" />
    </form>
  );
};

describe(KindField, () => {
  it("says which kind is on, and changes it with a click", async () => {
    const screen = await render(<Form start="spend" />);
    const spend = screen.getByRole("radio", { name: "Spend" });
    const income = screen.getByRole("radio", { name: "Income" });

    await expect.element(spend).toBeChecked();
    await expect.element(income).not.toBeChecked();

    await screen.getByText("Income").click();

    await expect.element(income).toBeChecked();
    await expect.element(spend).not.toBeChecked();
  });

  it("is one Tab stop, on the kind that is on, with arrow keys between the two", async () => {
    const screen = await render(<Form start="income" />);
    const spend = screen.getByRole("radio", { name: "Spend" });

    await userEvent.tab();

    await expect
      .element(screen.getByRole("radio", { name: "Income" }))
      .toHaveFocus();

    await userEvent.keyboard("{ArrowLeft}");

    await expect.element(spend).toHaveFocus();
    await expect.element(spend).toBeChecked();

    await userEvent.tab();

    await expect.element(screen.getByLabelText("Amount")).toHaveFocus();
  });
});
