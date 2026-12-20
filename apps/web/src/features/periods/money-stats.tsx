import { cn } from "cn";

import { formatAmount } from "#/lib/money.ts";

/** Earned · Spent · Left in one row. Left turns red below zero. */
export function MoneyStats({
  earned,
  spent,
  currency,
}: {
  earned: number;
  spent: number;
  currency: string;
}) {
  const left = earned - spent;
  return (
    <dl className="grid grid-cols-3 gap-6">
      <Stat label="Earned" amount={earned} currency={currency} />
      <Stat label="Spent" amount={spent} currency={currency} />
      <Stat
        label="Left"
        amount={left}
        currency={currency}
        className={left < 0 ? "text-destructive" : undefined}
      />
    </dl>
  );
}

function Stat({
  label,
  amount,
  currency,
  className,
}: {
  label: string;
  amount: number;
  currency: string;
  className?: string;
}) {
  return (
    // A size container, so the number grows with its column, not the screen.
    <div className="@container grid min-w-0 gap-1">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="flex flex-wrap items-baseline gap-x-1 [overflow-wrap:anywhere]">
        <span className={cn("text-lg font-semibold tabular-nums @[9rem]:text-xl", className)}>
          {formatAmount(amount, currency)}
        </span>
        <span className="text-xs text-muted-foreground">{currency}</span>
      </dd>
    </div>
  );
}
