import { getRouteApi } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Pencil, Plus } from "lucide-react";

import { PersonLabel } from "#/components/category-label.tsx";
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
import { formatDate, formatMoney } from "#/lib/money.ts";
import { refreshFamilyData } from "#/lib/queries.ts";

import { IncomeDialog } from "./income-dialog.tsx";
import { deleteIncome } from "./api.ts";
import { incomesQuery } from "./queries.ts";

const routeApi = getRouteApi("/_app/incomes");

export function IncomesPage() {
  const { family } = routeApi.useRouteContext();
  const { data: incomes } = useSuspenseQuery(incomesQuery);
  const queryClient = useQueryClient();

  return (
    <section className="grid grid-cols-1 gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Incomes</h1>
        <IncomeDialog
          currency={family.currency}
          trigger={
            <Button>
              <Plus />
              Add income
            </Button>
          }
        />
      </div>

      {incomes.length === 0 ? (
        <p className="rounded-lg border border-dashed p-10 text-center text-muted-foreground">
          No incomes yet.
        </p>
      ) : (
        <TableCard>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Note</TableHead>
                <TableHead>Added by</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="w-24">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {incomes.map((income) => (
                <TableRow key={income.id}>
                  <TableCell className="whitespace-nowrap @max-xl:order-2 @max-[22rem]:col-span-2 @max-xl:text-muted-foreground">
                    {formatDate(income.date)}
                  </TableCell>
                  <TableCell className="max-w-80 truncate @xl:@max-3xl:w-full @xl:@max-3xl:max-w-0 @max-xl:order-1 @max-xl:col-span-2 @max-xl:font-medium @max-xl:empty:hidden">
                    {income.note}
                  </TableCell>
                  <TableCell className="text-muted-foreground @max-xl:order-3 @max-xl:col-start-2 @max-[22rem]:col-span-2 @max-[22rem]:col-start-1">
                    <PersonLabel
                      name={income.addedBy}
                      icon={income.addedByIcon}
                      color={income.addedByColor}
                    />
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums @max-xl:col-start-3 @max-xl:row-start-1">
                    {formatMoney(income.amount, family.currency)}
                  </TableCell>
                  <TableCell className="@max-xl:col-start-3 @max-xl:row-span-2 @max-xl:row-start-2 @max-xl:self-end">
                    <RowActions>
                      <IncomeDialog
                        income={income}
                        currency={family.currency}
                        trigger={
                          <Button variant="ghost" size="icon-sm" aria-label="Edit income">
                            <Pencil />
                          </Button>
                        }
                      />
                      <DeleteButton
                        label="Delete income"
                        title="Delete this income?"
                        description={`${formatMoney(income.amount, family.currency)} on ${formatDate(income.date)} will be removed for everyone in your family.`}
                        onDelete={async () => {
                          await deleteIncome({ data: { id: income.id } });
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
