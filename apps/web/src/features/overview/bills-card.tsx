import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check } from "lucide-react";

import { CategoryIconBadge } from "#/components/category-label.tsx";
import { FieldError } from "#/components/field-error.tsx";
import { Button } from "#/components/ui/button.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "#/components/ui/card.tsx";
import { formatMoney } from "#/lib/money.ts";
import { refreshFamilyData } from "#/lib/queries.ts";
import { payBill } from "#/features/bills";
import type { CurrentBills } from "#/features/bills";

/** This period's bills. Paid logs what a bill still needs in one click. */
export function BillsCard({ bills, currency }: { bills: CurrentBills; currency: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Bills</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="grid grid-cols-1 gap-x-10 gap-y-3 md:grid-cols-2">
          {bills.map((item) => (
            <BillRow key={item.id} item={item} currency={currency} />
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function BillRow({ item, currency }: { item: CurrentBills[number]; currency: string }) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: () => payBill({ data: { billId: item.id } }),
    onSuccess: () => refreshFamilyData(queryClient),
  });
  const paid = item.left === 0;

  return (
    <li className="grid grid-cols-1 gap-1">
      <div className="flex min-h-8 items-center gap-3">
        <CategoryIconBadge icon={item.categoryIcon} color={item.categoryColor} />
        {/* The amount goes under the name when both don't fit. */}
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3">
          <span className="min-w-0 flex-[1_1_6rem] truncate font-medium">{item.name}</span>
          {/* Paid: what was spent. Otherwise what's still missing. */}
          <span
            className={paid ? "text-muted-foreground tabular-nums" : "font-medium tabular-nums"}
          >
            {formatMoney(paid ? (item.paidAmount ?? item.amount) : item.left, currency)}
          </span>
        </span>
        {paid ? (
          <span className="flex w-16 shrink-0 items-center justify-center gap-1 text-sm text-success">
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
            onClick={() => mutation.mutate()}
          >
            Paid
          </Button>
        )}
      </div>
      <FieldError errors={[mutation.error]} />
    </li>
  );
}
