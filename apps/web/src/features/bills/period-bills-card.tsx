import { Check } from "lucide-react";

import { CategoryIconBadge } from "#/components/category-label.tsx";
import { FieldError } from "#/components/field-error.tsx";
import { Button } from "#/components/ui/button.tsx";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "#/components/ui/card.tsx";
import { Input } from "#/components/ui/input.tsx";
import { useAmountFields } from "#/lib/use-amount-fields.ts";
import { amountError, formatMoney, toAmountInput } from "#/lib/money.ts";

import type { PeriodBillItem } from "./api.ts";
import { savePeriodBills } from "./api.ts";

/** One amount input per bill for this period. Empty means the usual amount. */
export function PeriodBillsCard({
  periodId,
  bills,
  fetchedAt,
  currency,
}: {
  periodId: string;
  bills: Array<PeriodBillItem>;
  fetchedAt: number;
  currency: string;
}) {
  const fields = useAmountFields({
    saved: new Map(bills.map((item) => [item.id, item.override])),
    fetchedAt,
    currency,
    save: (changes) =>
      savePeriodBills({
        data: { periodId, bills: changes.map(({ id, amount }) => ({ billId: id, amount })) },
      }),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Bills</CardTitle>
      </CardHeader>
      <form
        className="contents"
        onSubmit={(event) => {
          event.preventDefault();
          fields.submit();
        }}
      >
        <CardContent>
          <ul className="divide-y">
            {bills.map((item) => (
              <li key={item.id} className="flex items-center gap-3 py-4 first:pt-0 last:pb-0">
                <CategoryIconBadge icon={item.categoryIcon} color={item.categoryColor} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{item.name}</p>
                  {item.paidAmount !== null && (
                    <p className="flex items-center gap-1 text-sm text-muted-foreground tabular-nums">
                      {item.left === 0 && <Check className="size-4 text-success" />}
                      Paid {formatMoney(item.paidAmount, currency)}
                    </p>
                  )}
                </div>
                <Input
                  aria-label={`${item.name} amount`}
                  placeholder={toAmountInput(item.usualAmount, currency)}
                  className="w-36 shrink-0 text-right tabular-nums"
                  {...fields.field(item.id).input}
                />
              </li>
            ))}
          </ul>
        </CardContent>
        <CardFooter className="flex-col items-end gap-3">
          <FieldError
            errors={[
              fields.invalidText !== undefined &&
                amountError(
                  fields.invalidText,
                  currency,
                  "Amounts must be above 0, or empty for the usual one",
                ),
              fields.error,
            ]}
          />
          <Button type="submit" disabled={!fields.canSave}>
            Save bills
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
