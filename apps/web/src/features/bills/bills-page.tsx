import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { Pencil, Plus } from "lucide-react";

import { CategoryLabel } from "#/components/category-label.tsx";
import { DeleteButton } from "#/components/delete-button.tsx";
import { TableCard } from "#/components/table-card.tsx";
import { Button } from "#/components/ui/button.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "#/components/ui/table.tsx";
import { categoriesQuery } from "#/features/categories";
import { formatMoney } from "#/lib/money.ts";
import { refreshHouseholdData } from "#/lib/queries.ts";

import { deleteBill } from "./api.ts";
import { BillDialog } from "./bill-dialog.tsx";
import { billsQuery } from "./queries.ts";

const routeApi = getRouteApi("/_app/bills");

export const BillsPage = () => {
  const { household } = routeApi.useRouteContext();
  const { data: bills } = useSuspenseQuery(billsQuery);
  const { data: categories } = useSuspenseQuery(categoriesQuery);
  const queryClient = useQueryClient();

  return (
    <section className="grid gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Bills</h1>
        <BillDialog
          currency={household.currency}
          categories={categories}
          trigger={
            <Button>
              <Plus />
              Add bill
            </Button>
          }
        />
      </div>

      {bills.length === 0 ? (
        <p className="text-muted-foreground rounded-lg border border-dashed p-10 text-center">
          No bills yet.
        </p>
      ) : (
        <TableCard>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Category</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="w-24">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {bills.map((bill) => (
                <TableRow key={bill.id}>
                  <TableCell className="max-w-64">
                    <div className="truncate font-medium">{bill.name}</div>
                  </TableCell>
                  <TableCell>
                    <CategoryLabel
                      name={bill.categoryName}
                      icon={bill.categoryIcon}
                      color={bill.categoryColor}
                    />
                  </TableCell>
                  <TableCell className="text-right">
                    <span className="font-medium tabular-nums">
                      {formatMoney(bill.amount, household.currency)}
                    </span>
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <BillDialog
                        bill={bill}
                        currency={household.currency}
                        categories={categories}
                        trigger={
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Edit ${bill.name}`}
                          >
                            <Pencil />
                          </Button>
                        }
                      />
                      <DeleteButton
                        label={`Delete ${bill.name}`}
                        title={`Delete "${bill.name}"?`}
                        description="It leaves every budget. Spends it logged stay."
                        onDelete={async () => {
                          await deleteBill({ data: { id: bill.id } });
                          await refreshHouseholdData(queryClient);
                        }}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableCard>
      )}
    </section>
  );
};
