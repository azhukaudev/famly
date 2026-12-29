/// <reference types="node" />
import { AsyncLocalStorage } from "node:async_hooks";
import { setImmediate as untilRequestsWaitOrEnd } from "node:timers/promises";

import { holdStatements } from "./db.ts";

interface Statement {
  request: number;
  label: string;
  isRead: boolean;
  go: () => void;
}

type Outcome =
  | { status: "running" | "done" }
  | { status: "failed"; error: unknown };

export interface Run {
  /** Which request went at each step. */
  order: number[];
  /** What each step did, e.g. "A: insert period". */
  steps: string[];
  outcomes: Outcome[];
  /** What `check` said after the first step it didn't like. */
  broken: string | null;
}

interface Scenario {
  /** Puts the database in its starting state. */
  setUp: () => Promise<void>;
  requests: (() => Promise<void>)[];
  /** Looks at the database after every step. Says what is wrong, or null. */
  check: () => Promise<string | null>;
}

const current = new AsyncLocalStorage<number>();

const describeStatements = (statements: string[]) =>
  statements
    .map((text) => {
      const verb = /^\w+/u.exec(text)?.[0] ?? "?";

      const table =
        /\b(?:from|into|update) "(?<table>\w+)"/u.exec(text)?.groups?.table ??
        "?";

      return `${verb} ${table}`;
    })
    .join(" + ");

const run = async (
  { setUp, requests, check }: Scenario,
  pick: (waiting: Statement[], step: number) => Statement | null
) => {
  await setUp();
  const waiting: Statement[] = [];
  const outcomes: Outcome[] = requests.map(() => ({ status: "running" }));
  let abandoned = false;
  holdStatements(async (statements) => {
    const request = current.getStore();

    if (request === undefined || abandoned) {
      throw new Error("a statement ran outside of its request");
    }

    const turn = Promise.withResolvers<undefined>();
    waiting.push({
      request,
      label: `${"ABC"[request]}: ${describeStatements(statements)}`,
      isRead: statements.every((text) => /^select\b/iu.test(text)),
      go: () => {
        turn.resolve(undefined);
      },
    });
    waiting.sort((a, b) => a.request - b.request);
    await turn.promise;
  });

  try {
    for (const [index, request] of requests.entries()) {
      void current.run(index, async () => {
        try {
          await request();
          outcomes[index] = { status: "done" };
        } catch (error) {
          outcomes[index] = { status: "failed", error };
        }
      });
    }

    const result: Run = { outcomes, order: [], steps: [], broken: null };

    const takeSteps = async (): Promise<Run | null> => {
      await untilRequestsWaitOrEnd();

      if (result.steps.length > 0) {
        result.broken ??= await check();
      }

      if (waiting.length === 0) {
        if (outcomes.some(({ status }) => status === "running")) {
          throw new Error(
            "A request waits for something other than the database."
          );
        }

        return result;
      }

      const next = pick(waiting, result.order.length);

      if (next === null) {
        return null;
      }

      waiting.splice(waiting.indexOf(next), 1);
      result.order.push(next.request);
      result.steps.push(next.label);
      next.go();

      return await takeSteps();
    };

    return await takeSteps();
  } finally {
    abandoned = true;
    holdStatements(null);
  }
};

/** Runs the requests one after another, in the order given. */
export const runInTurn = async (scenario: Scenario, turns: number[]) => {
  const result = await run(
    scenario,
    (waiting) =>
      turns.flatMap((turn) =>
        waiting.filter(({ request }) => request === turn)
      )[0] ?? null
  );

  if (result === null) {
    throw new Error("Running in turn never gives up.");
  }

  return result;
};

/**
 * Runs the requests in every order. Two reads in a row see the same data whichever goes first,
 * so orders that differ only in that are run once. `skipSame: false` runs those too.
 */
export const runAllOrders = async (
  scenario: Scenario,
  { skipSame = true } = {}
) => {
  const results: Run[] = [];
  const todo: number[][] = [[]];

  const runNext = async (): Promise<Run[]> => {
    const startWith = todo.pop();

    if (startWith === undefined) {
      return results;
    }

    const chosen: number[] = [];
    let last: Statement | null = null;

    const result = await run(scenario, (waiting, step) => {
      const allowed = waiting.filter(
        (item) =>
          !skipSame ||
          !(last?.isRead === true && item.isRead) ||
          item.request >= last.request
      );

      const planned = startWith[step];

      if (planned === undefined) {
        for (const other of allowed.slice(1)) {
          todo.push([...chosen, waiting.indexOf(other)]);
        }
      }

      const next = planned === undefined ? allowed[0] : waiting[planned];

      if (next === undefined) {
        return null;
      }

      chosen.push(waiting.indexOf(next));
      last = next;

      return next;
    });

    if (result !== null) {
      results.push(result);
    }

    return await runNext();
  };

  return await runNext();
};
