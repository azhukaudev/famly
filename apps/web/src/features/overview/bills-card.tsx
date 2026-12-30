import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check } from "lucide-react";

import { CategoryIconBadge } from "#/components/category-label.tsx";
import { FieldError } from "#/components/field-error.tsx";
import { Button } from "#/components/ui/button.tsx";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "#/components/ui/card.tsx";
import { payBill } from "#/features/bills";
import type { CurrentBills } from "#/features/bills";
import { formatMoney } from "#/lib/money.ts";
import { refreshHouseholdData } from "#/lib/queries.ts";

/** This budget's bills. Paid logs what a bill still needs in one click. */
export const BillsCard = ({
  bills,
  currency,
}: {
  bills: CurrentBills;
  currency: string;
}) => (
  <Card>
    <CardHeader>
      <CardTitle>Bills</CardTitle>
    </CardHeader>
    <CardContent>
      <ul className="grid gap-x-10 gap-y-3 md:grid-cols-2">
        {bills.map((item) => (
          <BillRow key={item.id} item={item} currency={currency} />
        ))}
      </ul>
    </CardContent>
  </Card>
);

const BillRow = ({
  item,
  currency,
}: {
  item: CurrentBills[number];
  currency: string;
}) => {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async () => {
      await payBill({ data: { billId: item.id } });
    },
    onSuccess: async () => {
      await refreshHouseholdData(queryClient);
    },
  });

  const paid = item.left === 0;

  return (
    <li className="grid gap-1">
      <div className="flex min-h-8 items-center gap-3">
        <CategoryIconBadge
          icon={item.categoryIcon}
          color={item.categoryColor}
        />
        <span className="min-w-0 flex-1 truncate font-medium">{item.name}</span>
        <span
          className={
            paid
              ? "text-muted-foreground tabular-nums"
              : "font-medium tabular-nums"
          }
        >
          {formatMoney(
            paid ? (item.paidAmount ?? item.amount) : item.left,
            currency
          )}
        </span>
        {paid ? (
          <span className="text-success flex w-16 items-center justify-center gap-1 text-sm">
            <Check className="size-4" />
            Paid
          </span>
        ) : (
          <Button
            variant="outline"
            size="sm"
            className="w-16"
            aria-label={`Mark ${item.name} paid`}
            disabled={mutation.isPending}
            onClick={() => {
              mutation.mutate();
            }}
          >
            Paid
          </Button>
        )}
      </div>
      <FieldError errors={[mutation.error]} />
    </li>
  );
};
