import { getRouteApi } from "@tanstack/react-router";
import { useQueryClient, useSuspenseInfiniteQuery } from "@tanstack/react-query";
import { Pencil, Plus } from "lucide-react";

import { CategoryIconBadge } from "#/components/category-label.tsx";
import { DeleteButton } from "#/components/delete-button.tsx";
import { ShowMore } from "#/components/show-more.tsx";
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
import { formatDate, formatMoney } from "#/lib/money.ts";
import { refreshFamilyData } from "#/lib/queries.ts";

import { IncomeDialog } from "./income-dialog.tsx";
import { deleteIncome } from "./api.ts";
import { incomesQuery } from "./queries.ts";

const routeApi = getRouteApi("/_app/incomes");

export function IncomesPage() {
  const { family } = routeApi.useRouteContext();
  const query = useSuspenseInfiniteQuery(incomesQuery);
  const incomes = query.data.pages.flatMap((page) => page.rows);
  const queryClient = useQueryClient();

  return (
    <section className="grid gap-6">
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
                  <TableCell className="whitespace-nowrap">{formatDate(income.date)}</TableCell>
                  <TableCell className="max-w-80 truncate">{income.note}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {income.addedBy === null ? (
                      "—"
                    ) : (
                      <span className="inline-flex items-center gap-2">
                        <CategoryIconBadge
                          icon={income.addedByIcon}
                          color={income.addedByColor}
                          size="sm"
                        />
                        {income.addedBy}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums">
                    {formatMoney(income.amount, family.currency)}
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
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
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableCard>
      )}
      <ShowMore query={query} />
    </section>
  );
}
