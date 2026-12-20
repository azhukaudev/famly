// Front door: browser-safe.
export { IncomeDialog } from "./income-dialog.tsx";
export { incomesQuery } from "./queries.ts";
export { deleteIncome, listIncomes, saveIncome } from "./api.ts";
export type { Income } from "./api.ts";
export { IncomesPage } from "./incomes-page.tsx";
