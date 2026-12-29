import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import { cn } from "cn";
import { Plus } from "lucide-react";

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

import { formatPeriodDates, periodDisplayName } from "./dates.ts";
import { PeriodDialog } from "./period-dialog.tsx";
import { periodsQuery } from "./queries.ts";

const routeApi = getRouteApi("/_app/periods/");

export const PeriodsPage = () => {
  const { household } = routeApi.useRouteContext();
  const { data: periods } = useSuspenseQuery(periodsQuery);
  const navigate = useNavigate();
  const hasBills = periods.some((period) => period.toPay !== null);

  return (
    <section className="grid gap-6">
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
        <p className="text-muted-foreground rounded-lg border border-dashed p-10 text-center">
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
                {hasBills && (
                  <TableHead className="text-right">To pay</TableHead>
                )}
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
                    onClick={() => {
                      void navigate({
                        to: "/periods/$periodId",
                        params: { periodId: period.id },
                      });
                    }}
                  >
                    <TableCell>
                      <span className="inline-flex items-center gap-2 font-medium">
                        <Link
                          to="/periods/$periodId"
                          params={{ periodId: period.id }}
                          className="hover:underline"
                        >
                          {periodDisplayName(period)}
                        </Link>
                        {period.isCurrent && (
                          <span className="bg-primary text-primary-foreground rounded-full px-2 py-0.5 text-xs font-medium">
                            Current
                          </span>
                        )}
                      </span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <span className="text-muted-foreground">
                        {formatPeriodDates(period.startDate, period.endDate)}
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      <span className="tabular-nums">
                        {formatMoney(period.earned, household.currency)}
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      <span className="tabular-nums">
                        {formatMoney(period.spent, household.currency)}
                      </span>
                    </TableCell>
                    {hasBills && (
                      <TableCell className="text-right">
                        <span className="tabular-nums">
                          {formatMoney(toPay, household.currency)}
                        </span>
                      </TableCell>
                    )}
                    <TableCell className="text-right">
                      <span
                        className={cn(
                          "font-medium tabular-nums",
                          left < 0 && "text-destructive"
                        )}
                      >
                        {formatMoney(left, household.currency)}
                      </span>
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
};
