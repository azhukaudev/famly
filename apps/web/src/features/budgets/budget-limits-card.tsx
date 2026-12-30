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
import { amountError, formatMoney } from "#/lib/money.ts";
import { useAmountFields } from "#/lib/use-amount-fields.ts";

import type { BudgetDetail } from "./api.ts";
import { LimitBar } from "./limit-bar.tsx";

/** One limit input per category. Empty means no limit. All changes save together. */
export const BudgetLimitsCard = ({
  categories,
  fetchedAt,
  currency,
  onSave,
}: {
  categories: BudgetDetail["categories"];
  fetchedAt: number;
  currency: string;
  onSave: (
    limits: { categoryId: string; amount: number | null }[]
  ) => Promise<void>;
}) => {
  const fields = useAmountFields({
    fetchedAt,
    currency,
    lostChangeText: "A category was deleted, and its limit with it.",
    saved: new Map(categories.map((item) => [item.id, item.limit])),
    save: async (changes) => {
      await onSave(
        changes.map(({ id, amount }) => ({ categoryId: id, amount }))
      );
    },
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
          fields.submit();
        }}
      >
        <CardContent>
          {categories.length === 0 ? (
            <p className="text-muted-foreground py-6 text-center">
              No categories yet.
            </p>
          ) : (
            <ul className="divide-y">
              {categories.map((item) => {
                const { amount: limit, input } = fields.field(item.id);

                return (
                  <li
                    key={item.id}
                    className="grid grid-cols-1 gap-3 py-4 first:pt-0 last:pb-0"
                  >
                    <div className="flex items-center gap-3">
                      <CategoryIconBadge icon={item.icon} color={item.color} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{item.name}</p>
                        <p className="text-muted-foreground truncate text-sm tabular-nums">
                          {formatMoney(item.spent, currency)} spent
                          {limit !== null &&
                            (item.spent > limit ? (
                              <span className="text-destructive font-medium">
                                {" "}
                                · {formatMoney(
                                  item.spent - limit,
                                  currency
                                )}{" "}
                                over
                              </span>
                            ) : (
                              ` · ${formatMoney(limit - item.spent, currency)} left`
                            ))}
                        </p>
                      </div>
                      <div className="w-36 shrink-0 tabular-nums">
                        <Input
                          aria-label={`${item.name} limit`}
                          placeholder="No limit"
                          className="text-right"
                          {...input}
                        />
                      </div>
                    </div>
                    {limit !== null && (
                      <LimitBar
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
        {(categories.length > 0 || fields.lostChange) && (
          <CardFooter>
            <div className="flex w-full flex-col items-end gap-3">
              <FieldError
                errors={[
                  fields.invalidText !== undefined &&
                    amountError(
                      fields.invalidText,
                      currency,
                      "Limits must be above 0, or empty for no limit"
                    ),
                  ...fields.errors,
                ]}
              />
              <Button type="submit" disabled={!fields.canSave}>
                Save limits
              </Button>
            </div>
          </CardFooter>
        )}
      </form>
    </Card>
  );
};
