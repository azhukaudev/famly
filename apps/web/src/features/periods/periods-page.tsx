import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { cn } from "cn";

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
import { formatMoney } from "#/lib/money.ts";

import { PeriodDialog } from "./period-dialog.tsx";
import { formatPeriodDates, periodDisplayName } from "./dates.ts";
import { periodsQuery } from "./queries.ts";

const routeApi = getRouteApi("/_app/periods/");

export function PeriodsPage() {
  const { family } = routeApi.useRouteContext();
  const { data: periods } = useSuspenseQuery(periodsQuery);
  const navigate = useNavigate();
  const hasBills = periods.some((period) => period.toPay !== null);

  return (
    <section className="grid grid-cols-1 gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Periods</h1>
        <PeriodDialog
          trigger={
            <Button>
              <Plus />
              New period
            </Button>
          }
        />
      </div>

      {periods.length === 0 ? (
        <p className="rounded-lg border border-dashed p-10 text-center text-muted-foreground">
          No periods yet.
        </p>
      ) : (
        <TableCard>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Dates</TableHead>
                <TableHead className="text-right">Earned</TableHead>
                <TableHead className="text-right">Spent</TableHead>
                {hasBills && <TableHead className="text-right">To pay</TableHead>}
                <TableHead className="text-right">Left</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {periods.map((period) => {
                const toPay = period.toPay ?? 0;
                const left = period.earned - period.spent - toPay;
                return (
                  <TableRow
                    key={period.id}
                    className="cursor-pointer"
                    onClick={() =>
                      void navigate({ to: "/periods/$periodId", params: { periodId: period.id } })
                    }
                  >
                    <TableCell className="font-medium @max-xl:col-span-2 @max-xl:whitespace-normal @max-xl:[overflow-wrap:anywhere]">
                      <span className="inline-flex items-center gap-2">
                        <Link
                          to="/periods/$periodId"
                          params={{ periodId: period.id }}
                          className="hover:underline"
                        >
                          {periodDisplayName(period)}
                        </Link>
                        {period.isCurrent && (
                          <span className="shrink-0 rounded-full bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground">
                            Current
                          </span>
                        )}
                      </span>
                    </TableCell>
                    <TableCell className="text-muted-foreground @max-3xl:whitespace-normal @max-xl:col-span-2 @max-xl:row-start-2">
                      {formatPeriodDates(period.startDate, period.endDate)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums @max-xl:hidden">
                      {formatMoney(period.earned, family.currency)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums @max-xl:hidden">
                      {formatMoney(period.spent, family.currency)}
                    </TableCell>
                    {hasBills && (
                      <TableCell className="text-right tabular-nums @max-xl:hidden">
                        {formatMoney(toPay, family.currency)}
                      </TableCell>
                    )}
                    <TableCell
                      className={cn(
                        "text-right font-medium tabular-nums @max-xl:col-start-3 @max-xl:row-span-2 @max-xl:row-start-1",
                        left < 0 && "text-destructive",
                      )}
                    >
                      {/* The column headers are hidden then. */}
                      <span className="block text-xs font-normal text-muted-foreground @xl:hidden">
                        Left
                      </span>
                      {formatMoney(left, family.currency)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableCard>
      )}
    </section>
  );
}
