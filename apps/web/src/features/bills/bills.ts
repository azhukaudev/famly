// Which bills a period has and what is still to pay. Pure, so the server and tests share it.

/** A bill as stored: `amount` is the usual amount, `createdDate` the UTC day it was added. */
export type BillBase = { id: string; amount: number; createdDate: string };
/** A period's own amount for a bill. Null = the usual amount. */
export type PeriodOverride = { billId: string; amount: number | null };
/** Money spent on a bill inside the period: one row per spend, or one summed row. */
export type BillPayment = { billId: string; total: number };

export type PeriodBillItem<Bill extends BillBase> = Bill & {
  usualAmount: number;
  /** This period's own amount, or null for the usual one. */
  override: number | null;
  /** What this period should pay. */
  amount: number;
  /** What its spends in the period add up to, or null while unpaid. */
  paidAmount: number | null;
  /** What it still needs this period. 0 = fully paid. */
  left: number;
};

/** The bills of a period: every bill added on or before its last day. */
export function billsForPeriod<Bill extends BillBase>(
  bills: ReadonlyArray<Bill>,
  period: { endDate: string },
  overrides: ReadonlyArray<PeriodOverride>,
  payments: ReadonlyArray<BillPayment> = [],
): Array<PeriodBillItem<Bill>> {
  const overrideOf = new Map(overrides.map((row) => [row.billId, row.amount]));
  const paidOf = new Map<string, number>();
  for (const row of payments) {
    paidOf.set(row.billId, (paidOf.get(row.billId) ?? 0) + row.total);
  }
  return bills.flatMap((bill) => {
    if (bill.createdDate > period.endDate) {
      return [];
    }
    const override = overrideOf.get(bill.id) ?? null;
    const amount = override ?? bill.amount;
    const paidAmount = paidOf.get(bill.id) ?? null;
    return [
      {
        ...bill,
        usualAmount: bill.amount,
        override,
        amount,
        paidAmount,
        left: Math.max(0, amount - (paidAmount ?? 0)),
      },
    ];
  });
}

/** The money the bills still need: unpaid ones in full, part-paid ones what's missing. */
export function toPayTotal(items: ReadonlyArray<{ left: number }>) {
  return items.reduce((sum, item) => sum + item.left, 0);
}

/** This period's amounts to store: only for bills the period has, the last one per bill winning. */
export function overridesToSave(
  items: ReadonlyArray<{ id: string }>,
  requested: ReadonlyArray<{ billId: string; amount: number | null }>,
) {
  const amounts = new Map(requested.map((row) => [row.billId, row.amount]));
  return items.flatMap((item) =>
    amounts.has(item.id) ? [{ billId: item.id, amount: amounts.get(item.id) ?? null }] : [],
  );
}
