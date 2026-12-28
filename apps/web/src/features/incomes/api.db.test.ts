import { beforeEach, expect, it, vi } from "vite-plus/test";

import { resetTestDb } from "#/test/db.ts";
import { addFamily } from "#/test/seed.ts";

import { listIncomes, saveIncome } from "./api.ts";

vi.mock("@tanstack/react-start", async () => import("#/test/server-fn.ts"));
vi.mock("@tanstack/react-start/server", () => ({ getRequestHeaders: () => new Headers() }));
vi.mock("#/db/index.ts", async () => ({ db: (await import("#/test/db.ts")).testDb }));
vi.mock("#/features/auth/auth.ts", async () => import("#/test/session.ts"));

beforeEach(async () => {
  await resetTestDb();
});

it("gives the family's incomes page by page, newest first", async () => {
  await addFamily("other");
  await saveIncome({ data: { amount: 999, date: "2026-12-01", note: null } });
  await addFamily("a");
  for (let amount = 1; amount <= 51; amount++) {
    const date = `2026-${amount > 25 ? "12" : "11"}-01`;
    await saveIncome({ data: { amount, date, note: null } });
  }

  const first = await listIncomes({ data: { after: null } });
  const second = await listIncomes({ data: { after: first.next } });
  expect(second.next).toBeNull();
  expect(first.rows).toHaveLength(50);
  const amounts = [...first.rows, ...second.rows].map(({ amount }) => amount);
  expect(amounts.slice(0, 26).every((amount) => amount > 25)).toBe(true);
  expect([...amounts].sort((a, b) => a - b)).toEqual(Array.from({ length: 51 }, (_, i) => i + 1));
});
