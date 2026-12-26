import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { useState } from "react";

import { CategoryIconBadge } from "#/components/category-label.tsx";
import { FieldError } from "#/components/field-error.tsx";
import { Button } from "#/components/ui/button.tsx";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "#/components/ui/card.tsx";
import { Input } from "#/components/ui/input.tsx";
import {
  amountError,
  cleanAmountInput,
  formatMoney,
  parseAmount,
  toAmountInput,
} from "#/lib/money.ts";
import { refreshFamilyData } from "#/lib/queries.ts";

import type { PeriodBillItem } from "./api.ts";
import { savePeriodBills } from "./api.ts";

/** One amount input per bill for this period. Empty means the usual amount. */
export function PeriodBillsCard({
  periodId,
  bills,
  currency,
}: {
  periodId: string;
  bills: Array<PeriodBillItem>;
  currency: string;
}) {
  const queryClient = useQueryClient();
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      bills.map((item) => [
        item.id,
        item.override === null ? "" : toAmountInput(item.override, currency),
      ]),
    ),
  );

  // "" = the usual amount, null = can't read it.
  const read = (item: PeriodBillItem) => {
    const value = (values[item.id] ?? "").trim();
    return value === "" ? undefined : parseAmount(value, currency);
  };
  const invalid = bills.filter((item) => read(item) === null);
  const dirty = bills.some((item) => (read(item) ?? null) !== item.override);

  const mutation = useMutation({
    mutationFn: () =>
      savePeriodBills({
        data: {
          periodId,
          bills: bills.map((item) => ({ billId: item.id, amount: read(item) ?? null })),
        },
      }),
    onSuccess: () => refreshFamilyData(queryClient),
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
          if (invalid.length === 0) {
            mutation.mutate();
          }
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
                  aria-invalid={read(item) === null}
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder={toAmountInput(item.usualAmount, currency)}
                  className="w-36 shrink-0 text-right tabular-nums"
                  value={values[item.id] ?? ""}
                  onChange={(event) =>
                    setValues((current) => ({
                      ...current,
                      [item.id]: cleanAmountInput(event.target.value),
                    }))
                  }
                />
              </li>
            ))}
          </ul>
        </CardContent>
        <CardFooter className="flex-col items-end gap-3">
          <FieldError
            errors={[
              invalid[0] &&
                amountError(
                  values[invalid[0].id] ?? "",
                  currency,
                  "Amounts must be above 0, or empty for the usual one",
                ),
              mutation.error,
            ]}
          />
          <Button type="submit" disabled={!dirty || invalid.length > 0 || mutation.isPending}>
            Save bills
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
