import { cn } from "cn";

import { formatAmount } from "#/lib/money.ts";

/**
 * Earned · Spent · Left in one row. Left turns red below zero. With `toPay`, unpaid bills show
 * before Left and come off it.
 */
export const MoneyStats = ({
  earned,
  spent,
  toPay = null,
  currency,
}: {
  earned: number;
  spent: number;
  toPay?: number | null;
  currency: string;
}) => {
  const left = earned - spent - (toPay ?? 0);

  return (
    <dl
      className={cn(
        "grid gap-6",
        toPay === null ? "grid-cols-3" : "grid-cols-2 sm:grid-cols-4"
      )}
    >
      <Stat label="Earned" amount={earned} currency={currency} />
      <Stat label="Spent" amount={spent} currency={currency} />
      {toPay !== null && (
        <Stat label="To pay" amount={toPay} currency={currency} />
      )}
      <Stat
        label="Left"
        amount={left}
        currency={currency}
        className={left < 0 ? "text-destructive" : undefined}
      />
    </dl>
  );
};

const Stat = ({
  label,
  amount,
  currency,
  className,
}: {
  label: string;
  amount: number;
  currency: string;
  className?: string;
}) => (
  <div className="@container grid min-w-0 gap-1">
    <dt className="text-muted-foreground text-sm">{label}</dt>
    <dd className="flex flex-wrap items-baseline gap-x-1 [overflow-wrap:anywhere]">
      <span
        className={cn(
          "text-lg font-semibold tabular-nums @[9rem]:text-xl",
          className
        )}
      >
        {formatAmount(amount, currency)}
      </span>
      <span className="text-muted-foreground text-xs">{currency}</span>
    </dd>
  </div>
);
