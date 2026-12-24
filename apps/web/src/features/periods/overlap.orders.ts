import { beforeAll, describe, expect, it, vi } from "vite-plus/test";

import { UserError } from "#/lib/errors.ts";
import { shiftDays } from "#/test/dates.ts";
import { resetTestDb, sql } from "#/test/db.ts";
import { runAllOrders, runInTurn } from "#/test/orders.ts";
import type { Run } from "#/test/orders.ts";
import { addFamily, addPeriod } from "#/test/seed.ts";

import { deletePeriod, savePeriod } from "./api.ts";

// Checks a promise the app makes: no day is in two of a family's periods. Runs the real server
// functions, two at a time, in every order, for every choice of dates in a few days. How to read
// a failure: .claude/skills/verify-period-overlap/SKILL.md.

vi.mock("cloudflare:workers", () => ({ env: {} }));
vi.mock("@tanstack/react-start", async () => import("#/test/server-fn.ts"));
vi.mock("@tanstack/react-start/server", () => ({ getRequestHeaders: () => new Headers() }));
vi.mock("#/db/index.ts", async () => ({ db: (await import("#/test/db.ts")).testDb }));
vi.mock("#/features/auth/auth.ts", async () => import("#/test/session.ts"));

type Dates = { startDate: string; endDate: string };
type Existing = Dates & { id: string };
type Kind = "create" | "edit" | "delete";
type Request = { kind: Kind; text: string; send: () => Promise<void> };

// Across the end of a year, where dates change the most.
const DAYS = Array.from({ length: 4 }, (_, index) => shiftDays("2026-12-30", index));
const RANGES = DAYS.flatMap((startDate, index) =>
  DAYS.slice(index).map((endDate) => ({ startDate, endDate })),
);
const FAMILY = "family-a";

/** Every way to have up to two periods that don't overlap. */
const STARTS: Array<Array<Existing>> = [
  [],
  ...RANGES.map((dates) => [{ id: "old", ...dates }]),
  ...RANGES.flatMap((first) =>
    RANGES.filter((second) => first.endDate < second.startDate).map((second) => [
      { id: "old", ...first },
      { id: "older", ...second },
    ]),
  ),
];

const show = ({ startDate, endDate }: Dates) => `${startDate}..${endDate}`;

function requestsOf(kind: Kind, start: Array<Existing>): Array<Request> {
  if (kind === "create") {
    return RANGES.map((dates) => ({
      kind,
      text: `create ${show(dates)}`,
      send: async () => {
        await savePeriod({ data: { name: null, ...dates } });
      },
    }));
  }
  if (kind === "edit") {
    return start.flatMap(({ id }) =>
      RANGES.map((dates) => ({
        kind,
        text: `edit "${id}" to ${show(dates)}`,
        send: async () => {
          await savePeriod({ data: { id, name: null, ...dates } });
        },
      })),
    );
  }
  return start.map(({ id }) => ({
    kind,
    text: `delete "${id}"`,
    send: () => deletePeriod({ data: { id } }),
  }));
}

/** A day that is in two periods, or null. Counts days, so it shares no logic with the app. */
function sharedDay() {
  const periods = sql("select start_date, end_date from period");
  const day = DAYS.find(
    (item) =>
      periods.filter(({ start_date, end_date }) => start_date! <= item && item <= end_date!)
        .length > 1,
  );
  return day === undefined ? null : `${day} is in two periods`;
}

/** Everything found for two kinds of requests. */
async function explore(kinds: [Kind, Kind]) {
  const found = { orders: 0, saved: 0, inTurn: [] as Array<string>, together: [] as Array<string> };
  for (const start of STARTS) {
    const setUp = () => {
      sql("delete from period");
      for (const { id, startDate, endDate } of start) {
        addPeriod(FAMILY, id, startDate, endDate);
      }
    };
    const [firsts, seconds] = kinds.map((kind) => requestsOf(kind, start));
    for (const [index, a] of firsts.entries()) {
      // With two of the same kind, A and B swapped is the same case.
      for (const b of kinds[0] === kinds[1] ? seconds.slice(index) : seconds) {
        const scenario = { setUp, requests: [a.send, b.send], check: sharedDay };
        const tell = ({ steps, broken }: Run) =>
          [
            `Before: ${start.map((item) => `"${item.id}" ${show(item)}`).join(", ") || "no periods"}`,
            `A: ${a.text}`,
            `B: ${b.text}`,
            ...steps.map((step, number) => `  ${number + 1}. ${step}`),
            `After: ${broken}`,
          ].join("\n");
        // There is one database, so one run at a time.
        // oxlint-disable-next-line react-doctor/async-await-in-loop
        const inTurn = [await runInTurn(scenario, [0, 1]), await runInTurn(scenario, [1, 0])];
        const together = await runAllOrders(scenario);
        for (const { outcomes } of [...inTurn, ...together]) {
          found.orders += 1;
          for (const outcome of outcomes) {
            if (outcome.status === "failed" && !(outcome.error instanceof UserError)) {
              throw outcome.error;
            }
            found.saved += outcome.status === "done" ? 1 : 0;
          }
        }
        const brokenInTurn = inTurn.filter((run) => run.broken !== null);
        found.inTurn.push(...brokenInTurn.map(tell));
        if (brokenInTurn.length === 0) {
          found.together.push(...together.filter((run) => run.broken !== null).map(tell));
        }
      }
    }
  }
  return found;
}

const lines = (text: string) => text.split("\n").length;

/** Fails with the shortest example. */
function expectNone(broken: Array<string>) {
  if (broken.length > 0) {
    const shortest = broken.reduce((a, b) => (lines(b) < lines(a) ? b : a));
    expect.fail(`Broken in ${broken.length} orders. The shortest:\n\n${shortest}\n`);
  }
}

describe.for<[Kind, Kind]>([
  ["create", "create"],
  ["create", "edit"],
  ["create", "delete"],
  ["edit", "edit"],
  ["edit", "delete"],
  ["delete", "delete"],
])("%s and %s", (kinds) => {
  let found: Awaited<ReturnType<typeof explore>>;
  beforeAll(async () => {
    resetTestDb();
    addFamily("a");
    found = await explore(kinds);
    process.stdout.write(`${kinds.join(" and ")}: ${found.orders} orders\n`);
  });

  it("really saves something", () => {
    expect(found.saved).toBeGreaterThan(0);
  });

  it("no shared day, one after another", () => {
    expectNone(found.inTurn);
  });

  it("no shared day, at the same time", () => {
    expectNone(found.together);
  });
});
