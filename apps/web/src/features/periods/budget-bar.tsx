import { cn } from "cn";

import { formatAmount, formatMoney } from "#/lib/money.ts";

// Share of the limit at which a bar turns amber.
const WARN_AT = 0.8;

/** "120.00 of 300.00", plus how much over when spending passed the limit. */
export function SpentOfLimit({
  spent,
  limit,
  currency,
}: {
  spent: number;
  limit: number;
  currency: string;
}) {
  return (
    <span className="text-sm tabular-nums">
      <span className="font-medium">{formatAmount(spent, currency)}</span>
      <span className="text-muted-foreground"> of {formatAmount(limit, currency)}</span>
      {spent > limit && (
        <span className="font-medium text-destructive">
          {" "}
          · {formatAmount(spent - limit, currency)} over
        </span>
      )}
    </span>
  );
}

/** Green below 80% of the limit, amber from 80%, red over it. */
export function BudgetBar({
  label,
  spent,
  limit,
  currency,
}: {
  label: string;
  spent: number;
  limit: number;
  currency: string;
}) {
  const over = spent > limit;
  const warn = !over && spent >= limit * WARN_AT;
  const percent = Math.min(100, (spent / limit) * 100);

  return (
    <div
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- <progress> can't be styled like this in every browser.
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={limit}
      aria-valuenow={Math.min(spent, limit)}
      aria-valuetext={`${formatMoney(spent, currency)} of ${formatMoney(limit, currency)}`}
      className="h-2 overflow-hidden rounded-full bg-muted"
    >
      <div
        className={cn(
          "h-full w-(--bar-width) rounded-full",
          over ? "bg-destructive" : warn ? "bg-warning" : "bg-success",
        )}
        style={{ "--bar-width": `${percent}%` }}
      />
    </div>
  );
}
