import { cn } from "cn";

import type { TransactionKind } from "#/lib/transaction-kinds.ts";

import { segment } from "./segment.ts";

const CHOICES = [
  { kind: "spend", label: "Spend" },
  { kind: "income", label: "Income" },
] as const;

/**
 * Native radios give one Tab stop and arrow keys between the two. A dialog finds its first and last
 * Tab stop by tabIndex, so the radio that is off says there that it is none.
 */
export const KindField = ({
  field,
}: {
  field: {
    name: string;
    state: { value: TransactionKind };
    handleChange: (kind: TransactionKind) => void;
  };
}) => (
  <fieldset className="flex gap-1">
    <legend className="sr-only">Kind</legend>
    {CHOICES.map(({ kind, label }) => {
      const isOn = field.state.value === kind;

      return (
        <label
          key={kind}
          className={cn(
            segment(isOn),
            "relative outline-offset-2 has-focus-visible:outline-2"
          )}
        >
          <input
            type="radio"
            name={field.name}
            value={kind}
            checked={isOn}
            tabIndex={isOn ? 0 : -1}
            onChange={() => {
              field.handleChange(kind);
            }}
            className="sr-only"
          />
          {label}
        </label>
      );
    })}
  </fieldset>
);
