import { getRouteApi } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Pencil, Plus } from "lucide-react";

import { CategoryLabel } from "#/components/category-label.tsx";
import { DeleteButton } from "#/components/delete-button.tsx";
import { RowActions, TableCard } from "#/components/table-card.tsx";
import { Button } from "#/components/ui/button.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "#/components/ui/table.tsx";
import { formatMoney } from "#/lib/money.ts";
import { refreshFamilyData } from "#/lib/queries.ts";
import { categoriesQuery } from "#/features/categories";

import { BillDialog } from "./bill-dialog.tsx";
import { deleteBill } from "./api.ts";
import { billsQuery } from "./queries.ts";

const routeApi = getRouteApi("/_app/bills");

export function BillsPage() {
  const { family } = routeApi.useRouteContext();
  const { data: bills } = useSuspenseQuery(billsQuery);
  const { data: categories } = useSuspenseQuery(categoriesQuery);
  const queryClient = useQueryClient();

  return (
    <section className="grid grid-cols-1 gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Bills</h1>
        <BillDialog
          currency={family.currency}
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
        <p className="rounded-lg border border-dashed p-10 text-center text-muted-foreground">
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
                  <TableCell className="max-w-64 truncate font-medium @max-xl:col-span-2">
                    {bill.name}
                  </TableCell>
                  <TableCell className="@max-xl:col-span-2 @max-xl:row-start-2 @max-xl:whitespace-normal @max-xl:[overflow-wrap:anywhere]">
                    <CategoryLabel
                      name={bill.categoryName}
                      icon={bill.categoryIcon}
                      color={bill.categoryColor}
                    />
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums @max-xl:col-start-3 @max-xl:row-start-1">
                    {formatMoney(bill.amount, family.currency)}
                  </TableCell>
                  <TableCell className="@max-xl:col-start-3 @max-xl:row-start-2">
                    <RowActions>
                      <BillDialog
                        bill={bill}
                        currency={family.currency}
                        categories={categories}
                        trigger={
                          <Button variant="ghost" size="icon-sm" aria-label={`Edit ${bill.name}`}>
                            <Pencil />
                          </Button>
                        }
                      />
                      <DeleteButton
                        label={`Delete ${bill.name}`}
                        title={`Delete "${bill.name}"?`}
                        description="It leaves every period. Spends it logged stay."
                        onDelete={async () => {
                          await deleteBill({ data: { id: bill.id } });
                          await refreshFamilyData(queryClient);
                        }}
                      />
                    </RowActions>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableCard>
      )}
    </section>
  );
}
