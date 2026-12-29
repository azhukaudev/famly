import {
  useQueryClient,
  useSuspenseInfiniteQuery,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Link, getRouteApi } from "@tanstack/react-router";
import { cn } from "cn";
import { ArrowDown, Pencil, Plus, X } from "lucide-react";
import type { ComponentProps } from "react";

import {
  CategoryIconBadge,
  CategoryLabel,
  IconBadge,
} from "#/components/category-label.tsx";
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
import { billsQuery } from "#/features/bills";
import { categoriesQuery } from "#/features/categories";
import { formatDate, formatMoney } from "#/lib/money.ts";
import { refreshHouseholdData } from "#/lib/queries.ts";

import { deleteTransaction } from "./api.ts";
import type { Transaction } from "./api.ts";
import { transactionsQuery } from "./queries.ts";
import type { TransactionFilter } from "./queries.ts";
import { segment } from "./segment.ts";
import {
  AddTransactionDialog,
  EditTransactionDialog,
} from "./transaction-dialog.tsx";

const routeApi = getRouteApi("/_app/transactions");

const LISTS = [
  { label: "All" },
  { kind: "spend", label: "Spends" },
  { kind: "income", label: "Incomes" },
] as const satisfies (TransactionFilter & { label: string })[];

export const TransactionsPage = () => {
  const { household } = routeApi.useRouteContext();
  const { kind, date } = routeApi.useSearch();
  const query = useSuspenseInfiniteQuery(transactionsQuery({ kind, date }));
  const transactions = query.data.pages.flatMap((page) => page.rows);
  const { data: categories } = useSuspenseQuery(categoriesQuery);
  const { data: bills } = useSuspenseQuery(billsQuery);
  const choices = { currency: household.currency, categories, bills };
  const listed = kind === undefined ? "transactions" : `${kind}s`;

  return (
    <section className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h1 className="text-2xl font-semibold">Transactions</h1>
        <AddTransactionDialog
          {...choices}
          kind={kind ?? "spend"}
          trigger={
            <Button>
              <Plus />
              Add transaction
            </Button>
          }
        />
      </div>

      <nav aria-label="Kind" className="flex gap-1">
        {LISTS.map((list) => (
          <KindLink key={list.label} {...list} date={date} />
        ))}
      </nav>

      {date !== undefined && (
        <div>
          <Button variant="secondary" size="sm" asChild>
            <Link
              to="/transactions"
              search={{ kind }}
              aria-label={`${formatDate(date)}, show all ${listed}`}
            >
              {formatDate(date)}
              <X />
            </Link>
          </Button>
        </div>
      )}

      {transactions.length === 0 ? (
        <p className="text-muted-foreground rounded-lg border border-dashed p-10 text-center">
          {date === undefined
            ? `No ${listed} yet.`
            : `No ${listed} on ${formatDate(date)}.`}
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
              {transactions.map((transaction) => (
                <TransactionRow
                  key={transaction.id}
                  {...choices}
                  transaction={transaction}
                />
              ))}
            </TableBody>
          </Table>
        </TableCard>
      )}
      <ShowMore query={query} />
    </section>
  );
};

const KindLink = ({
  kind,
  date,
  label,
}: TransactionFilter & { label: string }) => {
  const { kind: open } = routeApi.useSearch();

  return (
    <Link
      to="/transactions"
      search={{ kind, date }}
      activeOptions={{ exact: true }}
      className={segment(kind === open)}
    >
      {label}
    </Link>
  );
};

const TransactionRow = ({
  transaction,
  ...choices
}: Omit<ComponentProps<typeof EditTransactionDialog>, "trigger">) => {
  const queryClient = useQueryClient();
  const { id, kind, note } = transaction;
  const amount = formatMoney(transaction.amount, choices.currency);
  const date = formatDate(transaction.date);

  return (
    <TableRow>
      <TableCell className="whitespace-nowrap">{date}</TableCell>
      <TableCell>
        {kind === "income" ? (
          <span className="inline-flex items-center gap-2">
            <IconBadge icon={ArrowDown} color="var(--success)" />
            Income
          </span>
        ) : (
          <CategoryLabel
            name={transaction.categoryName}
            icon={transaction.categoryIcon}
            color={transaction.categoryColor}
          />
        )}
      </TableCell>
      <TableCell className="max-w-64">
        <div className="truncate">{note}</div>
      </TableCell>
      <TableCell>
        <AddedBy transaction={transaction} />
      </TableCell>
      <TableCell className="text-right">
        <span
          className={cn(
            "font-medium tabular-nums",
            kind === "income" && "text-success"
          )}
        >
          {kind === "income" ? `+${amount}` : amount}
        </span>
      </TableCell>
      <TableCell>
        <div className="flex justify-end gap-1">
          <EditTransactionDialog
            {...choices}
            transaction={transaction}
            trigger={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Edit ${kind}`}
              >
                <Pencil />
              </Button>
            }
          />
          <DeleteButton
            label={`Delete ${kind}`}
            title={`Delete this ${kind}?`}
            description={`${amount} on ${date} will be removed for everyone in your household.`}
            onDelete={async () => {
              await deleteTransaction({ data: { id } });
              await refreshHouseholdData(queryClient);
            }}
          />
        </div>
      </TableCell>
    </TableRow>
  );
};

const AddedBy = ({ transaction }: { transaction: Transaction }) => {
  const { addedBy, addedByIcon, addedByColor } = transaction;

  if (addedBy === null) {
    return <span className="text-muted-foreground">—</span>;
  }

  return (
    <span className="text-muted-foreground inline-flex items-center gap-2">
      <CategoryIconBadge icon={addedByIcon} color={addedByColor} size="sm" />
      {addedBy}
    </span>
  );
};
