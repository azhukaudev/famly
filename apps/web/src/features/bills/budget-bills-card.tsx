import { Check } from "lucide-react";

import { CategoryIconBadge } from "#/components/category-label.tsx";
import { FieldError } from "#/components/field-error.tsx";
import { Button } from "#/components/ui/button.tsx";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "#/components/ui/card.tsx";
import { Input } from "#/components/ui/input.tsx";
import { amountError, formatMoney, toAmountInput } from "#/lib/money.ts";
import { useAmountFields } from "#/lib/use-amount-fields.ts";

import type { BudgetBillItem } from "./api.ts";
import { saveBudgetBills } from "./api.ts";

/** One amount input per bill for this budget. Empty means the usual amount. */
export const BudgetBillsCard = ({
  budgetId,
  bills,
  fetchedAt,
  currency,
}: {
  budgetId: string;
  bills: BudgetBillItem[];
  fetchedAt: number;
  currency: string;
}) => {
  const fields = useAmountFields({
    fetchedAt,
    currency,
    lostChangeText: "A bill was deleted, and its amount with it.",
    saved: new Map(bills.map((item) => [item.id, item.override])),
    save: async (changes) => {
      await saveBudgetBills({
        data: {
          budgetId,
          bills: changes.map(({ id, amount }) => ({ billId: id, amount })),
        },
      });
    },
  });

  if (bills.length === 0 && !fields.lostChange) {
    return null;
  }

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
              <li
                key={item.id}
                className="flex items-center gap-3 py-4 first:pt-0 last:pb-0"
              >
                <CategoryIconBadge
                  icon={item.categoryIcon}
                  color={item.categoryColor}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{item.name}</p>
                  {item.paidAmount !== null && (
                    <p className="text-muted-foreground flex items-center gap-1 text-sm tabular-nums">
                      {item.left === 0 && (
                        <Check className="text-success size-4" />
                      )}
                      Paid {formatMoney(item.paidAmount, currency)}
                    </p>
                  )}
                </div>
                <div className="w-36 shrink-0 tabular-nums">
                  <Input
                    aria-label={`${item.name} amount`}
                    placeholder={toAmountInput(item.usualAmount, currency)}
                    className="text-right"
                    {...fields.field(item.id).input}
                  />
                </div>
              </li>
            ))}
          </ul>
        </CardContent>
        <CardFooter>
          <div className="flex w-full flex-col items-end gap-3">
            <FieldError
              errors={[
                fields.invalidText !== undefined &&
                  amountError(
                    fields.invalidText,
                    currency,
                    "Amounts must be above 0, or empty for the usual one"
                  ),
                ...fields.errors,
              ]}
            />
            <Button type="submit" disabled={!fields.canSave}>
              Save bills
            </Button>
          </div>
        </CardFooter>
      </form>
    </Card>
  );
};
