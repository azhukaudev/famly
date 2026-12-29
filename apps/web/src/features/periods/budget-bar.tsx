import { cn } from "cn";

import { formatAmount, formatMoney } from "#/lib/money.ts";

const WARN_AT = 0.8;

/** "120.00 of 300.00", plus how much over when spending passed the limit. */
export const SpentOfLimit = ({
  spent,
  limit,
  currency,
}: {
  spent: number;
  limit: number;
  currency: string;
}) => (
  <span className="text-sm tabular-nums">
    <span className="font-medium">{formatAmount(spent, currency)}</span>
    <span className="text-muted-foreground">
      {" "}
      of {formatAmount(limit, currency)}
    </span>
    {spent > limit && (
      <span className="text-destructive font-medium">
        {" "}
        · {formatAmount(spent - limit, currency)} over
      </span>
    )}
  </span>
);

const barColor = (spent: number, limit: number) => {
  if (spent > limit) {
    return "bg-destructive";
  }

  return spent >= limit * WARN_AT ? "bg-warning" : "bg-success";
};

export const BudgetBar = ({
  label,
  spent,
  limit,
  currency,
}: {
  label: string;
  spent: number;
  limit: number;
  currency: string;
}) => {
  const percent = Math.min(100, (spent / limit) * 100);

  return (
    <div className="relative">
      <progress
        aria-label={label}
        aria-valuetext={`${formatMoney(spent, currency)} of ${formatMoney(limit, currency)}`}
        max={limit}
        value={Math.min(spent, limit)}
        className="sr-only"
      />
      <div aria-hidden className="bg-muted h-2 overflow-hidden rounded-full">
        <div
          className={cn(
            "h-full w-(--bar-width) rounded-full",
            barColor(spent, limit)
          )}
          style={{ "--bar-width": `${percent}%` }}
        />
      </div>
    </div>
  );
};
