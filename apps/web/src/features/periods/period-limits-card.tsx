import { useMutation, useQueryClient } from "@tanstack/react-query";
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
import type { PeriodDetail } from "./api.ts";
import { savePeriodLimits } from "./api.ts";

import { BudgetBar } from "./budget-bar.tsx";

type Category = PeriodDetail["categories"][number];

/** One limit input per category. Empty means no limit. All rows save together. */
export function PeriodLimitsCard({
  periodId,
  categories,
  currency,
}: {
  periodId: string;
  categories: Array<Category>;
  currency: string;
}) {
  const queryClient = useQueryClient();
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      categories.map((item) => [
        item.id,
        item.limit === null ? "" : toAmountInput(item.limit, currency),
      ]),
    ),
  );

  // "" = no limit, null = can't read it.
  const read = (item: Category) => {
    const value = (values[item.id] ?? "").trim();
    return value === "" ? undefined : parseAmount(value, currency);
  };
  const invalid = categories.filter((item) => read(item) === null);
  const dirty = categories.some((item) => (read(item) ?? null) !== item.limit);

  const mutation = useMutation({
    mutationFn: () =>
      savePeriodLimits({
        data: {
          periodId,
          limits: categories.map((item) => ({ categoryId: item.id, amount: read(item) ?? null })),
        },
      }),
    onSuccess: () => refreshFamilyData(queryClient),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Limits</CardTitle>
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
          {categories.length === 0 ? (
            <p className="py-6 text-center text-muted-foreground">No categories yet.</p>
          ) : (
            <ul className="divide-y">
              {categories.map((item) => {
                const limit = read(item);
                const hasLimit = typeof limit === "number";
                return (
                  <li key={item.id} className="grid grid-cols-1 gap-3 py-4 first:pt-0 last:pb-0">
                    <div className="flex items-center gap-3">
                      <CategoryIconBadge icon={item.icon} color={item.color} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{item.name}</p>
                        <p className="truncate text-sm text-muted-foreground tabular-nums">
                          {formatMoney(item.spent, currency)} spent
                          {hasLimit &&
                            (item.spent > limit ? (
                              <span className="font-medium text-destructive">
                                {" "}
                                · {formatMoney(item.spent - limit, currency)} over
                              </span>
                            ) : (
                              ` · ${formatMoney(limit - item.spent, currency)} left`
                            ))}
                        </p>
                      </div>
                      <Input
                        aria-label={`${item.name} limit`}
                        aria-invalid={limit === null}
                        inputMode="decimal"
                        autoComplete="off"
                        placeholder="No limit"
                        className="w-36 shrink-0 text-right tabular-nums"
                        value={values[item.id] ?? ""}
                        onChange={(event) =>
                          setValues((current) => ({
                            ...current,
                            [item.id]: cleanAmountInput(event.target.value),
                          }))
                        }
                      />
                    </div>
                    {hasLimit && (
                      <BudgetBar
                        label={item.name}
                        spent={item.spent}
                        limit={limit}
                        currency={currency}
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
        {categories.length > 0 && (
          <CardFooter className="flex-col items-end gap-3">
            <FieldError
              errors={[
                invalid[0] &&
                  amountError(
                    values[invalid[0].id] ?? "",
                    currency,
                    "Limits must be above 0, or empty for no limit",
                  ),
                mutation.error,
              ]}
            />
            <Button type="submit" disabled={!dirty || invalid.length > 0 || mutation.isPending}>
              Save limits
            </Button>
          </CardFooter>
        )}
      </form>
    </Card>
  );
}
