import { Link, getRouteApi } from "@tanstack/react-router";
import { useQueryClient, useSuspenseInfiniteQuery, useSuspenseQuery } from "@tanstack/react-query";
import { Pencil, Plus, X } from "lucide-react";

import { CategoryIconBadge, CategoryLabel } from "#/components/category-label.tsx";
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
import { categoriesQuery } from "#/features/categories";
import { billsQuery } from "#/features/bills";

import { SpendDialog } from "./spend-dialog.tsx";
import { deleteSpend } from "./api.ts";
import { spendsQuery } from "./queries.ts";

const routeApi = getRouteApi("/_app/spends");

export function SpendsPage() {
  const { family } = routeApi.useRouteContext();
  const { date } = routeApi.useSearch();
  const query = useSuspenseInfiniteQuery(spendsQuery(date));
  const spends = query.data.pages.flatMap((page) => page.rows);
  const { data: categories } = useSuspenseQuery(categoriesQuery);
  const { data: bills } = useSuspenseQuery(billsQuery);
  const queryClient = useQueryClient();

  return (
    <section className="grid gap-6">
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
                  <TableCell className="whitespace-nowrap">{formatDate(spend.date)}</TableCell>
                  <TableCell>
                    <CategoryLabel
                      name={spend.categoryName}
                      icon={spend.categoryIcon}
                      color={spend.categoryColor}
                    />
                  </TableCell>
                  <TableCell className="max-w-64 truncate">{spend.note}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {spend.addedBy === null ? (
                      "—"
                    ) : (
                      <span className="inline-flex items-center gap-2">
                        <CategoryIconBadge
                          icon={spend.addedByIcon}
                          color={spend.addedByColor}
                          size="sm"
                        />
                        {spend.addedBy}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums">
                    {formatMoney(spend.amount, family.currency)}
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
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
