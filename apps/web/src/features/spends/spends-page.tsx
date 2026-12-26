import { Link, getRouteApi } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Pencil, Plus, X } from "lucide-react";

import { CategoryLabel, PersonLabel } from "#/components/category-label.tsx";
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
import { categoriesQuery } from "#/features/categories";
import { billsQuery } from "#/features/bills";

import { SpendDialog } from "./spend-dialog.tsx";
import { deleteSpend } from "./api.ts";
import { spendsQuery } from "./queries.ts";

const routeApi = getRouteApi("/_app/spends");

export function SpendsPage() {
  const { family } = routeApi.useRouteContext();
  const { date } = routeApi.useSearch();
  const { data: allSpends } = useSuspenseQuery(spendsQuery);
  const spends = date ? allSpends.filter((spend) => spend.date === date) : allSpends;
  const { data: categories } = useSuspenseQuery(categoriesQuery);
  const { data: bills } = useSuspenseQuery(billsQuery);
  const queryClient = useQueryClient();

  return (
    <section className="grid grid-cols-1 gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Spends</h1>
        <SpendDialog
          currency={family.currency}
          categories={categories}
          bills={bills}
          trigger={
            <Button>
              <Plus />
              Add spend
            </Button>
          }
        />
      </div>

      {date && (
        <div>
          <Button variant="secondary" size="sm" asChild>
            <Link to="/spends" aria-label={`${formatDate(date)}, show all spends`}>
              {formatDate(date)}
              <X />
            </Link>
          </Button>
        </div>
      )}

      {spends.length === 0 ? (
        <p className="rounded-lg border border-dashed p-10 text-center text-muted-foreground">
          {date ? `No spends on ${formatDate(date)}.` : "No spends yet."}
        </p>
      ) : (
        <TableCard>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Note</TableHead>
                <TableHead>Added by</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="w-24">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {spends.map((spend) => (
                <TableRow key={spend.id}>
                  <TableCell className="whitespace-nowrap @max-xl:order-3 @max-[22rem]:col-span-2 @max-xl:ml-9 @max-xl:text-muted-foreground">
                    {formatDate(spend.date)}
                  </TableCell>
                  <TableCell className="@max-xl:order-1 @max-xl:col-span-2 @max-xl:font-medium @max-xl:whitespace-normal @max-xl:[overflow-wrap:anywhere]">
                    <CategoryLabel
                      name={spend.categoryName}
                      icon={spend.categoryIcon}
                      color={spend.categoryColor}
                    />
                  </TableCell>
                  <TableCell className="max-w-64 truncate @xl:@max-3xl:w-full @xl:@max-3xl:max-w-0 @max-xl:order-2 @max-xl:col-span-2 @max-xl:ml-9 @max-xl:empty:hidden">
                    {spend.note}
                  </TableCell>
                  <TableCell className="text-muted-foreground @max-xl:order-4 @max-xl:col-start-2 @max-[22rem]:col-span-2 @max-[22rem]:col-start-1 @max-[22rem]:ml-9">
                    <PersonLabel
                      name={spend.addedBy}
                      icon={spend.addedByIcon}
                      color={spend.addedByColor}
                    />
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums @max-xl:col-start-3 @max-xl:row-start-1">
                    {formatMoney(spend.amount, family.currency)}
                  </TableCell>
                  <TableCell className="@max-xl:col-start-3 @max-xl:row-span-2 @max-xl:row-start-2 @max-xl:self-end">
                    <RowActions>
                      <SpendDialog
                        spend={spend}
                        currency={family.currency}
                        categories={categories}
                        bills={bills}
                        trigger={
                          <Button variant="ghost" size="icon-sm" aria-label="Edit spend">
                            <Pencil />
                          </Button>
                        }
                      />
                      <DeleteButton
                        label="Delete spend"
                        title="Delete this spend?"
                        description={`${formatMoney(spend.amount, family.currency)} on ${formatDate(spend.date)} will be removed for everyone in your family.`}
                        onDelete={async () => {
                          await deleteSpend({ data: { id: spend.id } });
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
