/// <reference types="node" />
import { AsyncLocalStorage } from "node:async_hooks";
import { setImmediate as settle } from "node:timers/promises";

import { holdStatements } from "./db.ts";

// Runs requests at the same time in every order their database statements can take. D1 runs one
// statement, or one batch, at a time, and everything between two of them stays inside one
// request. So the order of the statements is all that can differ from one run to the next.

type Statement = { request: number; label: string; isRead: boolean; go: () => void };
type Outcome = { status: "running" | "done" } | { status: "failed"; error: unknown };

export type Run = {
  /** Which request went at each step. */
  order: Array<number>;
  /** What each step did, e.g. "A: insert period". */
  steps: Array<string>;
  outcomes: Array<Outcome>;
  /** What `check` said after the first step it didn't like. */
  broken: string | null;
};

type Scenario = {
  /** Puts the database in its starting state. */
  setUp: () => Promise<void>;
  requests: Array<() => Promise<void>>;
  /** Looks at the database after every step. Says what is wrong, or null. */
  check: () => Promise<string | null>;
};

const current = new AsyncLocalStorage<number>();

function describeStatements(statements: Array<string>) {
  return statements
    .map((text) => {
      const verb = /^\w+/.exec(text)?.[0] ?? "?";
      const table = /\b(?:from|into|update) "(\w+)"/.exec(text)?.[1] ?? "?";
      return `${verb} ${table}`;
    })
    .join(" + ");
}

/**
 * One run. `pick` chooses the next statement from the waiting ones, or gives up on this order
 * with null.
 */
async function run(
  { setUp, requests, check }: Scenario,
  pick: (waiting: Array<Statement>, step: number) => Statement | null,
): Promise<Run | null> {
  await setUp();
  const waiting: Array<Statement> = [];
  const outcomes: Array<Outcome> = requests.map(() => ({ status: "running" }));
  let abandoned = false;
  holdStatements((statements) => {
    const request = current.getStore();
    if (request === undefined || abandoned) {
      throw new Error("a statement ran outside of its request");
    }
    return new Promise((resolve) => {
      waiting.push({
        request,
        label: `${"ABC"[request]}: ${describeStatements(statements)}`,
        isRead: statements.every((text) => /^select\b/i.test(text)),
        go: resolve,
      });
      waiting.sort((a, b) => a.request - b.request);
    });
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

    const result: Run = { order: [], steps: [], outcomes, broken: null };
    for (;;) {
      // Lets everything run that doesn't wait for the database, so each step is over before the
      // next one starts.
      await settle();
      if (result.steps.length > 0) {
        result.broken ??= await check();
      }
      if (waiting.length === 0) {
        if (outcomes.some(({ status }) => status === "running")) {
          throw new Error("A request waits for something other than the database.");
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
    }
  } finally {
    abandoned = true;
    holdStatements(null);
  }
}

/** Runs the requests one after another, in the order given. */
export async function runInTurn(scenario: Scenario, turns: Array<number>) {
  const result = await run(
    scenario,
    (waiting) =>
      turns.flatMap((turn) => waiting.filter(({ request }) => request === turn))[0] ?? null,
  );
  if (result === null) {
    throw new Error("Running in turn never gives up.");
  }
  return result;
}

/**
 * Runs the requests in every order. Two reads in a row see the same data whichever goes first,
 * so orders that differ only in that are run once. `skipSame: false` runs those too.
 */
export async function runAllOrders(scenario: Scenario, { skipSame = true } = {}) {
  const results: Array<Run> = [];
  const todo: Array<Array<number>> = [[]];
  for (let start = todo.pop(); start !== undefined; start = todo.pop()) {
    const chosen: Array<number> = [];
    const startWith = start;
    let last: Statement | null = null;
    const result = await run(scenario, (waiting, step) => {
      const allowed = waiting.filter(
        (item) => !skipSame || !(last?.isRead && item.isRead) || item.request >= last.request,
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
  }
  return results;
}
