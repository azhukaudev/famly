import { describe, expect, it } from "vite-plus/test";

import { UserError } from "#/lib/errors.ts";
import { shiftDays } from "#/testing/dates.ts";
import { resetTestDb, sql } from "#/testing/db.ts";
import { runAllOrders, runInTurn } from "#/testing/orders.ts";
import type { Run } from "#/testing/orders.ts";
import { addHousehold, addMember, addBudget } from "#/testing/seed.ts";
import { showHousehold } from "#/testing/session.ts";

import { deleteBudget, saveBudget } from "./api.ts";

interface Dates {
  startDate: string;
  endDate: string;
}

type Existing = Dates & { id: string };

type Kind = "create" | "edit" | "delete";

interface Request {
  kind: Kind;
  text: string;
  send: () => Promise<void>;
}

const DAYS = Array.from({ length: 4 }, (_, index) =>
  shiftDays("2026-12-30", index)
);

const RANGES = DAYS.flatMap((startDate, index) =>
  DAYS.slice(index).map((endDate) => ({ startDate, endDate }))
);

const HOUSEHOLD = "household-a";

const OPENED_LAST = "household-b";

const STARTS: Existing[][] = [
  [],
  ...RANGES.map((dates) => [{ id: "old", ...dates }]),
  ...RANGES.flatMap((first) =>
    RANGES.flatMap((second) =>
      first.endDate < second.startDate
        ? [
            [
              { id: "old", ...first },
              { id: "older", ...second },
            ],
          ]
        : []
    )
  ),
];

const show = ({ startDate, endDate }: Dates) => `${startDate}..${endDate}`;

const changesOf = (from: Dates, to: Dates) => ({
  startDate: from.startDate === to.startDate ? undefined : to.startDate,
  endDate: from.endDate === to.endDate ? undefined : to.endDate,
});

const requestsOf = (kind: Kind, start: Existing[]) => {
  if (kind === "create") {
    return RANGES.map((dates) => ({
      kind,
      text: `create ${show(dates)}`,
      send: async () => {
        await saveBudget({ data: { name: null, ...dates } });
      },
    }));
  }

  if (kind === "edit") {
    return start.flatMap(({ id, ...saved }) =>
      RANGES.map((dates) => ({
        kind,
        text: `edit "${id}" to ${show(dates)}`,
        send: async () => {
          await saveBudget({ data: { id, ...changesOf(saved, dates) } });
        },
      }))
    );
  }

  return start.map(({ id }) => ({
    kind,
    text: `delete "${id}"`,
    send: async () => {
      await deleteBudget({ data: { id } });
    },
  }));
};

const sharedDay = async () => {
  const budgets = await sql(
    "select start_date, end_date from budget where household_id = ?",
    HOUSEHOLD
  );

  const day = DAYS.find(
    (item) =>
      budgets.filter(
        ({ start_date, end_date }) =>
          String(start_date) <= item && item <= String(end_date)
      ).length > 1
  );

  return day === undefined ? null : `${day} is in two budgets`;
};

interface Case {
  start: Existing[];
  requests: [Request, Request];
}

const casesOf = (kinds: [Kind, Kind]) =>
  STARTS.flatMap((start) => {
    const seconds = requestsOf(kinds[1], start);

    return requestsOf(kinds[0], start).flatMap((a, index) =>
      (kinds[0] === kinds[1] ? seconds.slice(index) : seconds).map(
        (b) => ({ start, requests: [a, b] }) satisfies Case
      )
    );
  });

const tell = ({ start, requests: [a, b] }: Case, { steps, broken }: Run) => {
  const before = start.map((item) => `"${item.id}" ${show(item)}`).join(", ");

  return [
    `Before: ${before === "" ? "no budgets" : before}`,
    `A: ${a.text}`,
    `B: ${b.text}`,
    ...steps.map((step, number) => `  ${number + 1}. ${step}`),
    `After: ${broken}`,
  ].join("\n");
};

const countSaved = (runs: Run[]) => {
  let saved = 0;

  for (const outcome of runs.flatMap(({ outcomes }) => outcomes)) {
    if (outcome.status === "failed" && !(outcome.error instanceof UserError)) {
      throw outcome.error;
    }

    saved += outcome.status === "done" ? 1 : 0;
  }

  return saved;
};

const runCase = async (found: Case) => {
  const scenario = {
    setUp: async () => {
      await sql("delete from budget where household_id = ?", HOUSEHOLD);
      await Promise.all(
        found.start.map(
          async ({ id, startDate, endDate }) =>
            await addBudget(HOUSEHOLD, id, startDate, endDate)
        )
      );
    },
    requests: found.requests.map(({ send }) => send),
    check: sharedDay,
  };

  const inTurn = [
    await runInTurn(scenario, [0, 1]),
    await runInTurn(scenario, [1, 0]),
  ];

  const together = await runAllOrders(scenario);

  const brokenOf = (runs: Run[]) =>
    runs.flatMap((run) => (run.broken === null ? [] : [tell(found, run)]));

  const brokenInTurn = brokenOf(inTurn);

  return {
    orders: inTurn.length + together.length,
    saved: countSaved([...inTurn, ...together]),
    inTurn: brokenInTurn,
    together: brokenInTurn.length === 0 ? brokenOf(together) : [],
  };
};

const sum = (numbers: number[]) => {
  let total = 0;

  for (const number of numbers) {
    total += number;
  }

  return total;
};

const explore = async (kinds: [Kind, Kind]) => {
  const results = await Array.fromAsync(casesOf(kinds), runCase);

  return {
    orders: sum(results.map(({ orders }) => orders)),
    saved: sum(results.map(({ saved }) => saved)),
    inTurn: results.flatMap(({ inTurn }) => inTurn),
    together: results.flatMap(({ together }) => together),
  };
};

const lines = (text: string) => text.split("\n").length;

const expectNone = (broken: string[]) => {
  if (broken.length > 0) {
    const [shortest] = broken.toSorted((a, b) => lines(a) - lines(b));
    expect.fail(
      `Broken in ${broken.length} orders. The shortest:\n\n${shortest}\n`
    );
  }
};

const PAIRS: [Kind, Kind][] = [
  ["create", "create"],
  ["create", "edit"],
  ["create", "delete"],
  ["edit", "edit"],
  ["edit", "delete"],
  ["delete", "delete"],
];

const showOneOfTwoHouseholds = async () => {
  await addHousehold("b");
  const { userId, householdId } = await addHousehold("a");
  await addMember(userId, OPENED_LAST, Date.now() + 60_000);
  await addBudget(OPENED_LAST, "elsewhere", "2026-12-01", "2027-01-31");
  showHousehold(householdId);
};

const explored = await Array.fromAsync(PAIRS, async (kinds) => {
  await resetTestDb();
  await showOneOfTwoHouseholds();
  const found = await explore(kinds);
  const name = kinds.join(" and ");
  process.stdout.write(`${name}: ${found.orders} orders\n`);

  return { name, ...found };
});

describe.each(explored)("$name", ({ saved, inTurn, together }) => {
  it("really saves something", () => {
    expect(saved).toBeGreaterThan(0);
  });

  it("no shared day, one after another", () => {
    expectNone(inTurn);
  });

  it("no shared day, at the same time", () => {
    expectNone(together);
  });
});
