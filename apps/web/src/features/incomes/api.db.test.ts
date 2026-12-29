import { beforeEach, describe, expect, it } from "vite-plus/test";

import { resetTestDb } from "#/testing/db.ts";
import { addHousehold } from "#/testing/seed.ts";

import { listIncomes, saveIncome } from "./api.ts";

describe(listIncomes, () => {
  beforeEach(async () => {
    await resetTestDb();
  });

  it("gives the household's incomes page by page, newest first", async () => {
    await addHousehold("other");
    await saveIncome({ data: { amount: 999, date: "2026-12-01", note: null } });
    await addHousehold("a");

    await Array.fromAsync({ length: 51 }, async (_, index) => {
      const amount = index + 1;
      const date = `2026-${amount > 25 ? "12" : "11"}-01`;
      await saveIncome({ data: { amount, date, note: null } });
    });

    const first = await listIncomes({ data: { after: null } });
    const second = await listIncomes({ data: { after: first.next } });

    expect(second.next).toBeNull();
    expect(first.rows).toHaveLength(50);

    const amounts = [...first.rows, ...second.rows].map(({ amount }) => amount);

    expect(amounts.slice(0, 26).every((amount) => amount > 25)).toBeTruthy();
    expect(amounts.toSorted((a, b) => a - b)).toStrictEqual(
      Array.from({ length: 51 }, (_, i) => i + 1)
    );
  });
});
