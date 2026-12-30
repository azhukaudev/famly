/** A bill as stored: `amount` is the usual amount, `createdDate` the UTC day it was added. */
export interface BillBase {
  id: string;
  amount: number;
  createdDate: string;
}

/** A budget's own amount for a bill. Null = the usual amount. */
export interface BudgetOverride {
  billId: string;
  amount: number | null;
}

/** Money spent on a bill inside the budget: one row per spend, or one summed row. */
export interface BillPayment {
  billId: string;
  total: number;
}

/**
 * The bills of a budget: every bill added on or before its last day. `amount` is what the budget
 * should pay, `override` its own amount or null for the usual one, `paidAmount` what the bill's spends
 * in the budget add up to or null while unpaid, and `left` what is still to pay.
 */
export const billsForBudget = <Bill extends BillBase>(
  bills: readonly Bill[],
  budget: { endDate: string },
  overrides: readonly BudgetOverride[],
  payments: readonly BillPayment[] = []
) => {
  const overrideOf = new Map(overrides.map((row) => [row.billId, row.amount]));
  const paidOf = new Map<string, number>();

  for (const row of payments) {
    paidOf.set(row.billId, (paidOf.get(row.billId) ?? 0) + row.total);
  }

  return bills.flatMap((bill) => {
    if (bill.createdDate > budget.endDate) {
      return [];
    }

    const override = overrideOf.get(bill.id) ?? null;
    const amount = override ?? bill.amount;
    const paidAmount = paidOf.get(bill.id) ?? null;

    return [
      {
        ...bill,
        override,
        amount,
        paidAmount,
        usualAmount: bill.amount,
        left: Math.max(0, amount - (paidAmount ?? 0)),
      },
    ];
  });
};

/** The money the bills still need: unpaid ones in full, part-paid ones what's missing. */
export const toPayTotal = (items: readonly { left: number }[]) =>
  items.reduce((sum, item) => sum + item.left, 0);

/** This budget's amounts to store: only for bills the budget has, the last one per bill winning. */
export const overridesToSave = (
  items: readonly { id: string }[],
  requested: readonly { billId: string; amount: number | null }[]
) => {
  const amounts = new Map(requested.map((row) => [row.billId, row.amount]));

  return items.flatMap((item) =>
    amounts.has(item.id)
      ? [{ billId: item.id, amount: amounts.get(item.id) ?? null }]
      : []
  );
};
