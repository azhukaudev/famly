/** Browser-safe, unlike the table that uses them. */
export const TRANSACTION_KINDS = ["spend", "income"] as const;

export type TransactionKind = (typeof TRANSACTION_KINDS)[number];
